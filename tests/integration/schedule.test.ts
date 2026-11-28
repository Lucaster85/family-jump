import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import {
  auditLog,
  businessHours,
  calendarExceptions,
  holidays,
  locations,
} from "../../src/core/db/schema";
import { getOpeningHours } from "../../src/core/hours";
import {
  confirmImport,
  createImportJob,
  registerImportJobHandlers,
  getImportJob,
} from "../../src/core/imports";
import "../../src/modules/_shared/importers";
import "../../src/core/lookups/definitions";
import { newId } from "../../src/core/ids";
import { runLookup } from "../../src/core/lookups";
import { clearJobHandlers } from "../../src/core/jobs/registry";
import { claimNextJob, runJob } from "../../src/core/jobs/worker";
import { FakeStorageProvider } from "../../src/core/providers/storage";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import { parseHolidayDate } from "../../src/modules/schedule/holidays-importer";
import {
  deleteCalendarExceptionAction,
  deleteHolidayAction,
  saveCalendarExceptionAction,
  saveDayHoursAction,
  saveHolidayAction,
  saveLocationAction,
} from "../../src/modules/schedule/actions/schedule-actions";
import { createTestDb, truncateAll } from "../helpers/db";

const testDb = createTestDb();
const { db } = testDb;
const STAFF = newId();
const MONDAY = "2037-10-12"; // fecha inventada: lunes
const TUESDAY = "2037-10-13";

let session: StaffSession | null;
let permissions: Map<string, number | null>;
let storage = new FakeStorageProvider();

beforeEach(async () => {
  await truncateAll(testDb);
  session = {
    staffMemberId: STAFF,
    userId: newId(),
    isSuperadmin: false,
    method: "password",
    locationIds: [],
  };
  permissions = new Map([["settings.manage", null]]);
  storage = new FakeStorageProvider();
  setActionRuntime({
    getDb: () => db,
    getStaffSession: async () => session,
    getCustomerSession: async () => null,
    getAuthContext: (s): AuthContext => ({
      session: s,
      getPermissions: async () => permissions,
      isModuleEnabled: async () => true,
    }),
    getClientIp: async () => "127.0.0.1",
  });
});
afterAll(async () => {
  setActionRuntime();
  await testDb.pool.end();
});

async function createLocation(name = "Sede Centro") {
  const result = await saveLocationAction({ name, isActive: true } as never);
  expect(result.ok).toBe(true);
  return (result as { data: { id: string } }).data.id;
}

const range = (opensAt: string, closesAt: string) => ({ opensAt, closesAt });

describe("sedes", () => {
  it("crea y edita una sede, con auditoría y quién la creó", async () => {
    const id = await createLocation();
    const [created] = await db.select().from(locations).where(eq(locations.id, id));
    expect(created).toMatchObject({
      name: "Sede Centro",
      timezone: "America/Argentina/Buenos_Aires",
      isActive: true,
      createdBy: STAFF,
    });

    const updated = await saveLocationAction({
      id,
      name: "Sede Centro Nueva",
      address: "Calle Falsa 123",
      isActive: true,
    } as never);
    expect(updated.ok).toBe(true);
    const [row] = await db.select().from(locations).where(eq(locations.id, id));
    expect(row).toMatchObject({
      name: "Sede Centro Nueva",
      address: "Calle Falsa 123",
      updatedBy: STAFF,
    });
    const log = await db.select().from(auditLog);
    expect(log.map((l) => l.action).sort()).toEqual(["location.created", "location.updated"]);
    expect(log.find((l) => l.action === "location.updated")?.before).toMatchObject({
      name: "Sede Centro",
    });
  });

  it("valida el nombre y la zona horaria", async () => {
    expect(await saveLocationAction({ name: "" } as never)).toMatchObject({
      ok: false,
      code: "invalid_input",
    });
    expect(
      await saveLocationAction({ name: "X", timezone: "Marte/Olympus" } as never),
    ).toMatchObject({ ok: false, code: "invalid_input" });
    expect(await saveLocationAction({ id: newId(), name: "X" } as never)).toMatchObject({
      ok: false,
      code: "not_found",
    });
  });

  it("sin el permiso de configuración no se puede nada", async () => {
    permissions = new Map();
    expect(await saveLocationAction({ name: "X" } as never)).toMatchObject({
      ok: false,
      code: "unauthorized",
    });
    expect(await db.select().from(locations)).toHaveLength(0);
  });
});

describe("horarios", () => {
  it("carga los tramos de un día y los reemplaza al guardar de nuevo; sin tramos, el día queda cerrado", async () => {
    const locationId = await createLocation();
    expect(
      await saveDayHoursAction({
        locationId,
        weekday: 2,
        ranges: [range("10:00", "14:00"), range("16:00", "20:00")],
      }),
    ).toMatchObject({ ok: true });
    expect((await getOpeningHours(db, locationId, TUESDAY)).ranges).toEqual([
      range("10:00", "14:00"),
      range("16:00", "20:00"),
    ]);

    await saveDayHoursAction({ locationId, weekday: 2, ranges: [range("09:00", "21:00")] });
    expect((await getOpeningHours(db, locationId, TUESDAY)).ranges).toEqual([
      range("09:00", "21:00"),
    ]);
    expect(await db.select().from(businessHours)).toHaveLength(1);

    await saveDayHoursAction({ locationId, weekday: 2, ranges: [] });
    expect(await getOpeningHours(db, locationId, TUESDAY)).toMatchObject({
      open: false,
      ranges: [],
    });
    const changes = (await db.select().from(auditLog)).filter(
      (l) => l.action === "business_hours.changed",
    );
    expect(changes).toHaveLength(3);
  });

  it("rechaza un cierre anterior a la apertura y tramos que se pisan, sin tocar lo guardado", async () => {
    const locationId = await createLocation();
    await saveDayHoursAction({ locationId, weekday: 1, ranges: [range("10:00", "20:00")] });
    expect(
      await saveDayHoursAction({ locationId, weekday: 1, ranges: [range("20:00", "10:00")] }),
    ).toMatchObject({ ok: false, code: "invalid_hours" });
    expect(
      await saveDayHoursAction({
        locationId,
        weekday: 1,
        ranges: [range("10:00", "14:00"), range("13:00", "18:00")],
      }),
    ).toMatchObject({ ok: false, code: "invalid_hours" });
    expect(await saveDayHoursAction({ locationId, weekday: 9, ranges: [] })).toMatchObject({
      ok: false,
      code: "invalid_input",
    });
    expect(await db.select().from(businessHours)).toHaveLength(1);
  });

  it("un día sin filas está cerrado y las sedes no se mezclan", async () => {
    const a = await createLocation("A");
    const b = await createLocation("B");
    await saveDayHoursAction({ locationId: a, weekday: 2, ranges: [range("10:00", "20:00")] });
    expect((await getOpeningHours(db, a, TUESDAY)).open).toBe(true);
    expect((await getOpeningHours(db, b, TUESDAY)).open).toBe(false);
  });
});

describe("feriados y días especiales", () => {
  it("EJEMPLO DEL PLAN con la base: lunes cerrado + feriado + horario especial de 14 a 20", async () => {
    const locationId = await createLocation();
    await saveDayHoursAction({ locationId, weekday: 2, ranges: [range("10:00", "20:00")] }); // el lunes (1) no tiene horario
    expect(await saveHolidayAction({ date: MONDAY, name: "Feriado de ejemplo" })).toMatchObject({
      ok: true,
    });

    // Feriado sin horario especial: queda cerrado, como cualquier lunes.
    expect(await getOpeningHours(db, locationId, MONDAY)).toMatchObject({
      open: false,
      isHoliday: true,
      holidayName: "Feriado de ejemplo",
    });

    // Se le carga un horario especial: abre de 14 a 20 y cuenta como feriado.
    expect(
      await saveCalendarExceptionAction({
        locationId,
        date: MONDAY,
        type: "special_hours",
        opensAt: "14:00",
        closesAt: "20:00",
      }),
    ).toMatchObject({ ok: true });
    expect(await getOpeningHours(db, locationId, MONDAY)).toMatchObject({
      open: true,
      isHoliday: true,
      ranges: [range("14:00", "20:00")],
    });

    // "Horario habitual" vuelve a borrar la excepción.
    await deleteCalendarExceptionAction({ locationId, date: MONDAY });
    expect(await getOpeningHours(db, locationId, MONDAY)).toMatchObject({
      open: false,
      isHoliday: true,
    });
  });

  it("la fecha de un feriado es única, se edita y se borra, con auditoría", async () => {
    const first = await saveHolidayAction({ date: MONDAY, name: "Uno" });
    const id = (first as { data: { id: string } }).data.id;
    expect(await saveHolidayAction({ date: MONDAY, name: "Otro" })).toMatchObject({
      ok: false,
      code: "duplicate_date",
    });
    expect(await saveHolidayAction({ id, date: MONDAY, name: "Uno renombrado" })).toMatchObject({
      ok: true,
    });
    expect(await saveHolidayAction({ id, date: TUESDAY, name: "Uno movido" })).toMatchObject({
      ok: true,
    });
    expect((await db.select().from(holidays))[0]).toMatchObject({
      date: TUESDAY,
      name: "Uno movido",
      updatedBy: STAFF,
    });
    expect(await deleteHolidayAction({ id })).toMatchObject({ ok: true });
    expect(await db.select().from(holidays)).toHaveLength(0);
    expect((await db.select().from(auditLog)).map((l) => l.action)).toEqual(
      expect.arrayContaining(["holiday.created", "holiday.updated", "holiday.deleted"]),
    );
  });

  it("valida la fecha y el nombre del feriado", async () => {
    expect(await saveHolidayAction({ date: "2037-02-30", name: "X" })).toMatchObject({
      ok: false,
      code: "invalid_input",
    });
    expect(await saveHolidayAction({ date: "12/10/2037", name: "X" })).toMatchObject({
      ok: false,
      code: "invalid_input",
    });
    expect(await saveHolidayAction({ date: MONDAY, name: "" })).toMatchObject({
      ok: false,
      code: "invalid_input",
    });
  });

  it("un día especial exige el horario, y es único por sede y fecha (se reemplaza)", async () => {
    const locationId = await createLocation();
    expect(
      await saveCalendarExceptionAction({ locationId, date: TUESDAY, type: "special_hours" }),
    ).toMatchObject({ ok: false, code: "invalid_hours" });
    expect(
      await saveCalendarExceptionAction({
        locationId,
        date: TUESDAY,
        type: "special_hours",
        opensAt: "20:00",
        closesAt: "10:00",
      }),
    ).toMatchObject({ ok: false, code: "invalid_hours" });
    await saveCalendarExceptionAction({
      locationId,
      date: TUESDAY,
      type: "closed",
      description: "Fiesta privada",
    });
    await saveCalendarExceptionAction({
      locationId,
      date: TUESDAY,
      type: "special_hours",
      opensAt: "12:00",
      closesAt: "18:00",
    });
    expect(await db.select().from(calendarExceptions)).toHaveLength(1);
    expect(await getOpeningHours(db, locationId, TUESDAY)).toMatchObject({
      open: true,
      ranges: [range("12:00", "18:00")],
    });
    expect(
      await saveCalendarExceptionAction({ locationId: newId(), date: TUESDAY, type: "closed" }),
    ).toMatchObject({ ok: false, code: "not_found" });
  });

  it("una excepción cerrada manda sobre el horario habitual", async () => {
    const locationId = await createLocation();
    await saveDayHoursAction({ locationId, weekday: 2, ranges: [range("10:00", "20:00")] });
    await saveCalendarExceptionAction({
      locationId,
      date: TUESDAY,
      type: "closed",
      description: "Obra",
    });
    expect(await getOpeningHours(db, locationId, TUESDAY)).toMatchObject({
      open: false,
      description: "Obra",
      exceptionType: "closed",
    });
  });

  it("sin el permiso de configuración no se puede nada", async () => {
    permissions = new Map();
    expect(await saveHolidayAction({ date: MONDAY, name: "X" })).toMatchObject({
      ok: false,
      code: "unauthorized",
    });
    expect(await saveDayHoursAction({ locationId: newId(), weekday: 1, ranges: [] })).toMatchObject(
      { ok: false, code: "unauthorized" },
    );
    expect(await db.select().from(holidays)).toHaveLength(0);
  });
});

describe("importador de feriados (primer importador real)", () => {
  async function importFile(text: string) {
    clearJobHandlers();
    registerImportJobHandlers({ storage: () => storage });
    const { id } = await createImportJob({
      db,
      storage,
      type: "holidays",
      filename: "feriados.csv",
      buffer: Buffer.from(text),
      actorId: STAFF,
    });
    const run = async () => {
      for (let guard = 0; guard < 10; guard++) {
        const job = await claimNextJob(db, "w", new Date(Date.now() + 10 * 365 * 24 * 3_600_000));
        if (!job) return;
        await runJob(db, job, () => new Date(Date.now() + 10 * 365 * 24 * 3_600_000));
      }
    };
    await run();
    const ready = await getImportJob(db, id);
    if (ready?.status === "ready" && ready.validRows > 0) {
      await confirmImport(db, id, STAFF);
      await run();
    }
    return getImportJob(db, id);
  }

  it("da de alta feriados (acepta AAAA-MM-DD y DD/MM/AAAA)", async () => {
    const job = await importFile(
      "fecha,nombre\n2037-10-12,Feriado de ejemplo\n13/10/2037,Otro feriado\n",
    );
    expect(job).toMatchObject({ status: "done", validRows: 2, fileKey: null });
    expect((await db.select().from(holidays)).map((h) => [h.date, h.name]).sort()).toEqual([
      ["2037-10-12", "Feriado de ejemplo"],
      ["2037-10-13", "Otro feriado"],
    ]);
    expect((await db.select().from(holidays)).every((h) => h.createdBy === STAFF)).toBe(true);
  });

  it("si la fecha ya existe, actualiza el nombre (no la duplica)", async () => {
    await saveHolidayAction({ date: MONDAY, name: "Nombre viejo" });
    await importFile("fecha,nombre\n2037-10-12,Nombre nuevo\n");
    const rows = await db.select().from(holidays);
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe("Nombre nuevo");
    expect((await db.select().from(auditLog)).some((l) => l.action === "holidays.imported")).toBe(
      true,
    );
  });

  it("una fecha inválida se informa con su fila y su columna, y las demás se importan", async () => {
    const clearedJob = await importFile(
      "fecha,nombre\n2037-10-12,Bien\nno-es-fecha,Mal\n2037-02-30,Imposible\n",
    );
    expect(clearedJob?.errorReport).toEqual([
      { row: 3, column: "Fecha", message: "No es una fecha válida (usá AAAA-MM-DD o DD/MM/AAAA)." },
      { row: 4, column: "Fecha", message: "No es una fecha válida (usá AAAA-MM-DD o DD/MM/AAAA)." },
    ]);
    expect(clearedJob).toMatchObject({ status: "done", validRows: 1, errorRows: 2 });
    expect(await db.select().from(holidays)).toHaveLength(1);
  });

  it("interpreta fechas con distintos formatos y rechaza las imposibles", () => {
    expect(parseHolidayDate("2037-1-5")).toBe("2037-01-05");
    expect(parseHolidayDate("5/1/2037")).toBe("2037-01-05");
    expect(parseHolidayDate("31-12-2037")).toBe("2037-12-31");
    expect(parseHolidayDate("31/04/2037")).toBeNull();
    expect(parseHolidayDate("hoy")).toBeNull();
  });
});

describe("lookups de sedes y feriados", () => {
  const lookupSession: StaffSession = {
    staffMemberId: STAFF,
    userId: null,
    isSuperadmin: false,
    method: "pin",
    locationIds: [],
  };
  const run = (key: string, q?: string) =>
    runLookup(key, { db, session: lookupSession, q, isModuleEnabled: async () => true });

  it("locations devuelve las sedes activas con identificador y nombre", async () => {
    await createLocation("Belgrano");
    const inactive = await saveLocationAction({ name: "Cerrada", isActive: false } as never);
    expect(inactive.ok).toBe(true);
    const result = await run("locations");
    expect(result).toMatchObject({ status: "ok" });
    const items = (result as { items: Record<string, unknown>[] }).items;
    expect(items.map((i) => i.name)).toEqual(["Belgrano"]);
    expect(Object.keys(items[0]).sort()).toEqual(["active", "id", "name"]);
    expect(((await run("locations", "belg")) as { items: unknown[] }).items).toHaveLength(1);
    expect(((await run("locations", "zzz")) as { items: unknown[] }).items).toHaveLength(0);
  });

  it("holidays devuelve identificador, nombre y la fecha como código; sin sesión, no autorizado", async () => {
    await saveHolidayAction({ date: MONDAY, name: "Feriado de ejemplo" });
    const items = ((await run("holidays")) as { items: Record<string, unknown>[] }).items;
    expect(items).toEqual([{ id: expect.any(String), name: "Feriado de ejemplo", code: MONDAY }]);
    expect(
      await runLookup("holidays", { db, session: null, isModuleEnabled: async () => true }),
    ).toEqual({ status: "unauthorized" });
  });
});
