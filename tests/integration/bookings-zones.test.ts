import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import { listSlotTemplates, listZones } from "../../src/core/bookings";
import { jumpProducts, slotTemplates } from "../../src/core/db/schema";
import { newId } from "../../src/core/ids";
import { runLookup } from "../../src/core/lookups";
import "../../src/core/lookups/definitions";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import { saveJumpConfigAction } from "../../src/modules/bookings/actions/jump-actions";
import {
  archiveSlotTemplateAction,
  archiveZoneAction,
  reorderSlotTemplatesAction,
  reorderZonesAction,
  saveSlotTemplateAction,
  saveZoneAction,
} from "../../src/modules/bookings/actions/zone-actions";
import {
  saveBundleGroupAction,
  saveBundleOptionAction,
} from "../../src/modules/catalog/actions/bundle-actions";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import { createTestDb, truncateAll } from "../helpers/db";
import { makeJump, makeLocation, makeProduct, makeStaff, makeZone } from "../helpers/factories";

// Zonas, reglas de aforo y configuración de salto (plan de la etapa 4, paso RS1).
const testDb = createTestDb();
const { db } = testDb;
let session: StaffSession | null = null;
let modules: string[] = ["bookings"];

async function as(roleKey: string) {
  session = {
    staffMemberId: await makeStaff(db, roleKey),
    userId: newId(),
    isSuperadmin: false,
    method: "password",
    locationIds: [],
  };
}

beforeEach(async () => {
  await truncateAll(testDb);
  await applyPermissionDefaults(db);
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

async function zone(locationId: string, name: string, capacity: number) {
  const result = await saveZoneAction({ zone: { locationId, name, capacity } });
  if (!result.ok) throw new Error(result.message);
  return result.data.id;
}

describe("zonas", () => {
  it("el admin carga «Área principal» (60) y «Kids Zone» (20), en orden, y las reordena", async () => {
    await as("admin");
    const location = await makeLocation(db);
    const main = await zone(location, "Área principal", 60);
    const kids = await zone(location, "Kids Zone", 20);
    expect(
      (await listZones(db, location)).map((z) => [z.name, z.capacity, z.turnoverMinutes]),
    ).toEqual([
      ["Área principal", 60, 10],
      ["Kids Zone", 20, 10],
    ]);
    expect((await reorderZonesAction({ locationId: location, ids: [kids, main] })).ok).toBe(true);
    expect((await listZones(db, location)).map((z) => z.name)).toEqual([
      "Kids Zone",
      "Área principal",
    ]);
  });

  it("nombre repetido en la misma sede (sin acentos ni mayúsculas) no; en otra sede, sí", async () => {
    await as("admin");
    const location = await makeLocation(db);
    const other = await makeLocation(db);
    await zone(location, "Área principal", 60);
    const repeated = await saveZoneAction({
      zone: { locationId: location, name: "area principal", capacity: 10 },
    });
    expect(repeated).toMatchObject({ ok: false, code: "name_taken" });
    expect(
      (await saveZoneAction({ zone: { locationId: other, name: "Área principal", capacity: 10 } }))
        .ok,
    ).toBe(true);
  });

  it("archivar una zona que usa un salto no archivado falla con el mensaje", async () => {
    await as("admin");
    const location = await makeLocation(db);
    const id = await zone(location, "Área principal", 60);
    await makeJump(db, await makeProduct(db), id);
    await makeJump(db, await makeProduct(db), id);
    expect(await archiveZoneAction({ id })).toMatchObject({
      ok: false,
      code: "zone_in_use",
      message: "La usan 2 saltos: pasalos a otra zona antes.",
    });
    const free = await zone(location, "Kids Zone", 20);
    expect((await archiveZoneAction({ id: free })).ok).toBe(true);
    expect((await listZones(db, location)).map((z) => z.name)).toEqual(["Área principal"]);
  });

  it("solo con bookings.setup: recepción y encargado no", async () => {
    const location = await makeLocation(db);
    for (const role of ["reception", "manager"]) {
      await as(role);
      expect(
        await saveZoneAction({ zone: { locationId: location, name: "X", capacity: 5 } }),
      ).toMatchObject({ ok: false, code: "unauthorized" });
    }
  });

  it("con el módulo de reservas apagado, nada", async () => {
    await as("admin");
    modules = [];
    const location = await makeLocation(db);
    expect(
      await saveZoneAction({ zone: { locationId: location, name: "X", capacity: 5 } }),
    ).toMatchObject({ ok: false, code: "unauthorized" });
  });
});

describe("reglas de aforo", () => {
  it("se guardan en orden, se reordenan y se archivan; hasta 20 por zona", async () => {
    await as("admin");
    const location = await makeLocation(db);
    const id = await zone(location, "Área principal", 60);
    const save = (name: string, over: Record<string, unknown>) =>
      saveSlotTemplateAction({
        zoneId: id,
        template: { name, weekdays: "1234567", holidayMode: "as_weekday", ...over } as never,
      });
    const sab = await save("Sábados de 15 a 19", {
      weekdays: "6",
      timeFrom: "15:00",
      timeTo: "19:00",
      capacity: 80,
      turnoverMinutes: 15,
    });
    const vac = await save("Vacaciones de invierno", {
      dateFrom: "2027-07-13",
      dateTo: "2027-07-24",
      capacity: 100,
    });
    if (!sab.ok || !vac.ok) throw new Error("no se guardaron");
    expect(
      await reorderSlotTemplatesAction({ zoneId: id, ids: [vac.data.id, sab.data.id] }),
    ).toMatchObject({ ok: true });
    const list = await listSlotTemplates(db, id);
    expect(list.map((t) => [t.name, t.values])).toEqual([
      ["Vacaciones de invierno", "100 lugares"],
      ["Sábados de 15 a 19", "80 lugares · recambio 15 min"],
    ]);
    expect(list[1].summary).toBe("Sábados · de 15 a 19");
    expect((await archiveSlotTemplateAction({ zoneId: id, id: sab.data.id })).ok).toBe(true);
    expect((await listSlotTemplates(db, id)).length).toBe(1);

    for (let i = 0; i < 19; i++) await save(`R${i}`, { capacity: 10 + i });
    expect(await save("La 21", { capacity: 5 })).toMatchObject({
      ok: false,
      code: "too_many_templates",
    });
    const rows = await db.select().from(slotTemplates).where(eq(slotTemplates.zoneId, id));
    expect(rows.length).toBe(21);
  });

  it("una regla de otra zona no se toca", async () => {
    await as("admin");
    const location = await makeLocation(db);
    const a = await zone(location, "A", 10);
    const b = await zone(location, "B", 10);
    const result = await saveSlotTemplateAction({
      zoneId: a,
      template: { name: "R", weekdays: "6", capacity: 5 } as never,
    });
    if (!result.ok) throw new Error(result.message);
    expect(await archiveSlotTemplateAction({ zoneId: b, id: result.data.id })).toMatchObject({
      ok: false,
      code: "template_not_found",
    });
  });
});

describe("configuración de salto", () => {
  it("un salto «2 horas» en Kids Zone de 2 a 6 años; la edita quien tiene catalog.manage", async () => {
    await as("admin");
    const location = await makeLocation(db);
    const kids = await makeZone(db, location, { name: "Kids Zone", capacity: 20 });
    const product = await makeProduct(db, { name: "Kids 2 horas" });
    const result = await saveJumpConfigAction({
      productId: product,
      config: { zoneId: kids, slotCount: 2, arrivalMinutes: 15, minAge: 2, maxAge: 6 } as never,
    });
    expect(result.ok).toBe(true);
    const [row] = await db.select().from(jumpProducts).where(eq(jumpProducts.productId, product));
    expect(row).toMatchObject({
      zoneId: kids,
      slotCount: 2,
      personsPerUnit: 1,
      minAge: 2,
      maxAge: 6,
    });
    // Guardar de nuevo reemplaza (uno por producto).
    await saveJumpConfigAction({
      productId: product,
      config: { zoneId: kids, slotCount: 1, arrivalMinutes: 10 } as never,
    });
    const rows = await db.select().from(jumpProducts).where(eq(jumpProducts.productId, product));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ slotCount: 1, arrivalMinutes: 10, minAge: null });
  });

  it("solo en saltos, con bookings prendido y catalog.manage", async () => {
    await as("admin");
    const location = await makeLocation(db);
    const z = await makeZone(db, location);
    const socks = await makeProduct(db, { type: "resale" });
    expect(
      await saveJumpConfigAction({
        productId: socks,
        config: { zoneId: z, arrivalMinutes: 15 } as never,
      }),
    ).toMatchObject({ ok: false, code: "not_a_jump" });
    const jump = await makeProduct(db);
    modules = [];
    expect(
      await saveJumpConfigAction({
        productId: jump,
        config: { zoneId: z, arrivalMinutes: 15 } as never,
      }),
    ).toMatchObject({ ok: false, code: "unauthorized" });
    modules = ["bookings"];
    await as("manager");
    expect(
      await saveJumpConfigAction({
        productId: jump,
        config: { zoneId: z, arrivalMinutes: 15 } as never,
      }),
    ).toMatchObject({ ok: false, code: "unauthorized" });
  });

  it("un combo con dos saltos no se guarda", async () => {
    await as("admin");
    const jumpA = await makeProduct(db, { name: "Salto 1 hora" });
    const jumpB = await makeProduct(db, { name: "Salto 2 horas" });
    const socks = await makeProduct(db, { name: "Medias", type: "resale" });
    const combo = await makeProduct(db, { name: "Salto + medias", type: "combo" });
    const option = (productId: string) => ({
      productId,
      quantity: "1",
      quantityBasis: "per_unit" as const,
      isDefault: true,
    });
    const salto = await saveBundleGroupAction({
      productId: combo,
      group: { name: "Salto", minChoices: 1, maxChoices: 1 },
      firstOption: option(jumpA),
    });
    if (!salto.ok) throw new Error(salto.message);
    const medias = await saveBundleGroupAction({
      productId: combo,
      group: { name: "Medias", minChoices: 1, maxChoices: 1 },
      firstOption: option(socks),
    });
    expect(medias.ok).toBe(true);
    // Otro salto en otro grupo, o en el mismo: no.
    expect(
      await saveBundleGroupAction({
        productId: combo,
        group: { name: "Otro", minChoices: 1, maxChoices: 1 },
        firstOption: option(jumpB),
      }),
    ).toMatchObject({
      ok: false,
      code: "one_jump_per_combo",
      message: "Un combo puede incluir un solo salto.",
    });
    expect(
      await saveBundleOptionAction({
        productId: combo,
        groupId: salto.data.id,
        option: { ...option(jumpB), isDefault: false },
      }),
    ).toMatchObject({ ok: false, code: "one_jump_per_combo" });
  });
});

describe("lookup zones", () => {
  it("devuelve identificador y nombre de las no archivadas; con bookings apagado, vacío", async () => {
    const location = await makeLocation(db);
    const a = await makeZone(db, location, { name: "Área principal", position: 1 });
    await makeZone(db, location, { name: "Vieja", position: 2, archivedAt: new Date() });
    const staffSession: StaffSession = {
      staffMemberId: await makeStaff(db, "reception"),
      userId: null,
      isSuperadmin: false,
      method: "password",
      locationIds: [],
    };
    const on = await runLookup("zones", {
      db,
      session: staffSession,
      isModuleEnabled: async () => true,
    });
    expect(on).toEqual({ status: "ok", items: [{ id: a, name: "Área principal" }] });
    const off = await runLookup("zones", {
      db,
      session: staffSession,
      isModuleEnabled: async () => false,
    });
    expect(off).toEqual({ status: "ok", items: [] });
  });
});
