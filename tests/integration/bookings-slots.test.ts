import { and, asc, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import { enqueueSlotSync, runSlotSync, syncRange } from "../../src/core/bookings";
import { registerBookingJobHandlers } from "../../src/core/bookings/jobs";
import {
  auditLog,
  businessHours,
  calendarExceptions,
  jobs,
  timeSlots,
} from "../../src/core/db/schema";
import { withTransaction } from "../../src/core/db/transaction";
import { newId } from "../../src/core/ids";
import { getJobHandler } from "../../src/core/jobs/registry";
import { clearSettingsCache, setSetting } from "../../src/core/settings";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import {
  liftSlotBlockAction,
  saveSlotBlockAction,
} from "../../src/modules/bookings/actions/block-actions";
import { archiveZoneAction } from "../../src/modules/bookings/actions/zone-actions";
import { saveDayHoursAction } from "../../src/modules/schedule/actions/schedule-actions";
import { saveBookingsSettingsAction } from "../../src/modules/settings/actions/settings-actions";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import { createTestDb, truncateAll } from "../helpers/db";
import {
  makeLocation,
  makeProduct,
  makeSlotTemplate,
  makeStaff,
  makeZone,
  occupySlotWithBooking,
} from "../helpers/factories";

// Franjas y bloqueos (plan de la etapa 4, paso RS2).
const testDb = createTestDb();
const { db } = testDb;
let session: StaffSession | null = null;
let modules: string[] = ["bookings"];

async function as(roleKey: string, ...locationIds: string[]) {
  session = {
    staffMemberId: await makeStaff(db, roleKey),
    userId: newId(),
    isSuperadmin: false,
    method: "password",
    locationIds,
  };
}

beforeEach(async () => {
  await truncateAll(testDb);
  await applyPermissionDefaults(db);
  clearSettingsCache();
  session = null;
  modules = ["bookings"];
  setActionRuntime({
    getDb: () => db,
    getStaffSession: async () => session,
    getCustomerSession: async () => null,
    getAuthContext: (s): AuthContext => ({
      session: s,
      getPermissions: (id) => getEffectivePermissions(db, id),
      isModuleEnabled: async (key) => modules.includes(key),
    }),
    getClientIp: async () => "127.0.0.1",
  });
});
afterAll(async () => {
  setActionRuntime();
  await testDb.pool.end();
});

/** Lunes 1/3/2027 a las 00:00 de Buenos Aires. */
const MONDAY = new Date("2027-03-01T03:00:00Z");

/** Sede abierta de 10 a 20 todos los días, con "Área principal" (60). */
async function park() {
  const location = await makeLocation(db);
  for (let weekday = 1; weekday <= 7; weekday++)
    await db
      .insert(businessHours)
      .values({ id: newId(), locationId: location, weekday, opensAt: "10:00", closesAt: "20:00" });
  const zone = await makeZone(db, location, { name: "Área principal", capacity: 60 });
  return { location, zone };
}

const slotsOf = (zoneId: string, date?: string) =>
  db
    .select()
    .from(timeSlots)
    .where(
      date
        ? and(eq(timeSlots.zoneId, zoneId), eq(timeSlots.businessDate, date))
        : eq(timeSlots.zoneId, zoneId),
    )
    .orderBy(asc(timeSlots.startsAt));

const week = { from: "2027-03-01", to: "2027-03-07" };

describe("syncSlots", () => {
  it("con el horario cargado, una zona nueva tiene franjas a 90 días (hoy y 90 más)", async () => {
    const { location, zone } = await park();
    const range = await syncRange(db, location, MONDAY);
    expect(range).toEqual({ from: "2027-03-01", to: "2027-05-30" });
    const report = await runSlotSync(db, location, { now: MONDAY });
    expect(report.created).toBe(91 * 10);
    const slots = await slotsOf(zone);
    expect(slots[0]).toMatchObject({ businessDate: "2027-03-01", capacity: 60, occupied: 0 });
    expect(slots.at(-1)?.businessDate).toBe("2027-05-30");
  });

  it("generar dos veces no duplica (idempotente)", async () => {
    const { location, zone } = await park();
    await runSlotSync(db, location, { now: MONDAY, ...week });
    const again = await runSlotSync(db, location, { now: MONDAY, ...week });
    expect(again).toMatchObject({ created: 0, updated: 0, deleted: 0 });
    expect(await slotsOf(zone)).toHaveLength(70);
  });

  it("una regla de aforo nueva actualiza la capacidad de las franjas sin reservas", async () => {
    const { location, zone } = await park();
    await runSlotSync(db, location, { now: MONDAY, ...week });
    await makeSlotTemplate(db, zone, {
      weekdays: "6",
      timeFrom: "15:00",
      timeTo: "19:00",
      capacity: 80,
      turnoverMinutes: 15,
    });
    const report = await runSlotSync(db, location, { now: MONDAY, ...week });
    expect(report.updated).toBe(4);
    const saturday = await slotsOf(zone, "2027-03-06");
    expect(saturday.map((s) => s.capacity)).toEqual([60, 60, 60, 60, 60, 80, 80, 80, 80, 60]);
    expect(saturday[5].turnoverMinutes).toBe(15);
  });

  it("cerrar un lunes borra sus franjas sin reservas y marca fuera de horario la que tiene reservas", async () => {
    const { location, zone } = await park();
    await runSlotSync(db, location, { now: MONDAY, ...week });
    const tuesday = await slotsOf(zone, "2027-03-02");
    await db.update(timeSlots).set({ occupied: 4 }).where(eq(timeSlots.id, tuesday[5].id));
    await db.insert(calendarExceptions).values({
      id: newId(),
      locationId: location,
      date: "2027-03-02",
      type: "closed",
    });
    const report = await runSlotSync(db, location, { now: MONDAY, ...week });
    expect(report).toMatchObject({ deleted: 9, outsideHours: 1 });
    const left = await slotsOf(zone, "2027-03-02");
    expect(left).toHaveLength(1);
    expect(left[0]).toMatchObject({ id: tuesday[5].id, outsideHours: true, occupied: 4 });
    // Si vuelve a abrir, deja de estar fuera de horario.
    await db.delete(calendarExceptions);
    await runSlotSync(db, location, { now: MONDAY, ...week });
    const back = await slotsOf(zone, "2027-03-02");
    expect(back).toHaveLength(10);
    expect(back.find((s) => s.id === tuesday[5].id)?.outsideHours).toBe(false);
  });

  it("no baja la capacidad por debajo de lo ocupado (y lo informa); sí la baja si alcanza", async () => {
    const { location, zone } = await park();
    await runSlotSync(db, location, { now: MONDAY, ...week });
    const [first, second] = await slotsOf(zone, "2027-03-03");
    await db.update(timeSlots).set({ occupied: 30 }).where(eq(timeSlots.id, first.id));
    await db.update(timeSlots).set({ occupied: 10 }).where(eq(timeSlots.id, second.id));
    await makeSlotTemplate(db, zone, { capacity: 20 });
    const report = await runSlotSync(db, location, { now: MONDAY, ...week });
    expect(report.cannotLower).toBe(1);
    const [a, b] = await slotsOf(zone, "2027-03-03");
    expect(a.capacity).toBe(60);
    expect(b.capacity).toBe(20);
  });

  it("nunca toca franjas que ya empezaron", async () => {
    const { location, zone } = await park();
    await runSlotSync(db, location, { now: MONDAY, ...week });
    await makeSlotTemplate(db, zone, { capacity: 5 });
    // Lunes a las 15:30: las de 10 a 15 ya empezaron.
    await runSlotSync(db, location, { now: new Date("2027-03-01T18:30:00Z"), ...week });
    const monday = await slotsOf(zone, "2027-03-01");
    expect(monday.map((s) => s.capacity)).toEqual([60, 60, 60, 60, 60, 60, 5, 5, 5, 5]);
  });
});

describe("zonas con franjas", () => {
  it("una zona con franjas futuras con reservas no se archiva; sin reservas, sí y sus franjas se borran", async () => {
    const { location, zone } = await park();
    await runSlotSync(db, location);
    const [slot] = (await slotsOf(zone)).filter((s) => s.startsAt > new Date());
    await db.update(timeSlots).set({ occupied: 1 }).where(eq(timeSlots.id, slot.id));
    await as("admin");
    expect(await archiveZoneAction({ id: zone })).toMatchObject({ ok: false, code: "zone_in_use" });
    await db.update(timeSlots).set({ occupied: 0 }).where(eq(timeSlots.id, slot.id));
    expect((await archiveZoneAction({ id: zone })).ok).toBe(true);
    await runSlotSync(db, location);
    expect((await slotsOf(zone)).filter((s) => s.startsAt > new Date())).toHaveLength(0);
  });
});

describe("la tarea slots.sync", () => {
  it("se encola en la misma transacción que el cambio de horario: cortada, no queda", async () => {
    const { location } = await park();
    await expect(
      withTransaction(
        async (tx) => {
          await enqueueSlotSync(tx, location);
          throw new Error("corte a propósito");
        },
        { db },
      ),
    ).rejects.toThrow("corte a propósito");
    expect(await db.select().from(jobs)).toHaveLength(0);

    await as("admin");
    const result = await saveDayHoursAction({
      locationId: location,
      weekday: 1,
      ranges: [{ opensAt: "12:00", closesAt: "18:00" }],
    });
    expect(result.ok).toBe(true);
    const queued = await db.select().from(jobs).where(eq(jobs.type, "slots.sync"));
    expect(queued.map((job) => job.payload)).toEqual([{ locationId: location }]);
  });

  it("el horario que deja reservas afuera avisa en el resultado", async () => {
    const { location, zone } = await park();
    await runSlotSync(db, location);
    const [slot] = (await slotsOf(zone)).filter((s) => s.startsAt > new Date());
    await db.update(timeSlots).set({ occupied: 2 }).where(eq(timeSlots.id, slot.id));
    // Desde RS4 cuenta reservas (por sus asignaciones), no franjas.
    await occupySlotWithBooking(db, {
      locationId: location,
      zoneId: zone,
      productId: await makeProduct(db),
      slot,
      persons: 2,
    });
    await as("admin");
    const weekday = ((new Date(`${slot.businessDate}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
    const result = await saveDayHoursAction({ locationId: location, weekday, ranges: [] });
    expect(result).toMatchObject({
      ok: true,
      data: { warning: "Hay 1 reserva en franjas que quedan fuera de horario." },
    });
  });

  it("con el módulo de reservas apagado no hace nada", async () => {
    registerBookingJobHandlers();
    const { location, zone } = await park();
    const handler = getJobHandler("slots.sync")!;
    await setSetting("platform.modules", [], null, db);
    await handler.handler({ locationId: location } as never, {
      db,
      jobId: "x",
      attempt: 1,
      now: MONDAY,
    });
    expect(await slotsOf(zone)).toHaveLength(0);
    await setSetting("platform.modules", ["bookings"], null, db);
    await handler.handler({ locationId: location, ...week } as never, {
      db,
      jobId: "x",
      attempt: 1,
      now: MONDAY,
    });
    expect(await slotsOf(zone)).toHaveLength(70);
  });

  it("cambiar el horizonte regenera las franjas de las sedes", async () => {
    await park();
    await as("admin");
    const result = await saveBookingsSettingsAction({
      holdMinutes: 15,
      horizonDays: 120,
      receptionCurrentSlotMinutes: 20,
      webCurrentSlotMinutes: 0,
      webMaxPersons: 20,
      customerReprogramHoursBefore: 24,
      customerReprogramMax: 2,
      reminderHoursBefore: 24,
      defaultArrivalMinutes: 15,
    });
    expect(result.ok).toBe(true);
    expect(await db.select().from(jobs).where(eq(jobs.type, "slots.sync"))).toHaveLength(1);
  });
});

describe("bloqueos", () => {
  const block = (location: string, over: Record<string, unknown> = {}) => ({
    block: {
      locationId: location,
      dateFrom: "2027-03-06",
      dateTo: "2027-03-06",
      timeFrom: "15:00",
      timeTo: "17:00",
      seats: 20,
      reason: "Cumpleaños privado",
      ...over,
    } as never,
  });

  it("20 lugares de 15 a 17 dejan 40 libres en las de 15 y 16; levantarlo los devuelve; queda en la auditoría", async () => {
    const { location, zone } = await park();
    await runSlotSync(db, location, { now: MONDAY, ...week });
    await as("manager", location);
    const saved = await saveSlotBlockAction(block(location));
    if (!saved.ok) throw new Error(saved.message);
    expect(saved.data.warning).toBeNull();
    const saturday = await slotsOf(zone, "2027-03-06");
    expect(saturday.map((s) => s.capacity - s.blockedSeats)).toEqual([
      60, 60, 60, 60, 60, 40, 40, 60, 60, 60,
    ]);
    expect((await liftSlotBlockAction({ id: saved.data.id })).ok).toBe(true);
    expect((await slotsOf(zone, "2027-03-06")).every((s) => s.blockedSeats === 0)).toBe(true);
    const actions = (await db.select().from(auditLog)).map((row) => row.action).sort();
    expect(actions).toEqual(["slot_block.created", "slot_block.lifted"]);
  });

  it("un cierre de una zona que deja franjas con más reservas que lugares se guarda y avisa", async () => {
    const { location, zone } = await park();
    await runSlotSync(db, location, { now: MONDAY, ...week });
    const saturday = await slotsOf(zone, "2027-03-06");
    for (const slot of saturday.slice(5, 8))
      await db.update(timeSlots).set({ occupied: 3 }).where(eq(timeSlots.id, slot.id));
    await as("admin", location);
    const saved = await saveSlotBlockAction(
      block(location, { zoneId: zone, timeFrom: "", timeTo: "", seats: null }),
    );
    expect(saved).toMatchObject({
      ok: true,
      data: { warning: "3 franjas quedan con más reservas que lugares." },
    });
    expect((await slotsOf(zone, "2027-03-06")).every((s) => s.blockedSeats === 60)).toBe(true);
  });

  it("solo con bookings.capacity (recepción no) y con el módulo prendido", async () => {
    const { location } = await park();
    await as("reception", location);
    expect(await saveSlotBlockAction(block(location))).toMatchObject({
      ok: false,
      code: "unauthorized",
    });
    await as("admin", location);
    modules = [];
    expect(await saveSlotBlockAction(block(location))).toMatchObject({
      ok: false,
      code: "unauthorized",
    });
  });

  it("una zona de otra sede no se puede bloquear", async () => {
    const { location } = await park();
    const other = await makeLocation(db);
    const foreign = await makeZone(db, other);
    await as("admin", location);
    expect(await saveSlotBlockAction(block(location, { zoneId: foreign }))).toMatchObject({
      ok: false,
      code: "zone_not_found",
    });
  });
});
