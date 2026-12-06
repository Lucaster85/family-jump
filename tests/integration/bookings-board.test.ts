import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import { createBooking, runSlotSync } from "../../src/core/bookings";
import { businessHours, slotBlocks } from "../../src/core/db/schema";
import { withTransaction } from "../../src/core/db/transaction";
import { newId } from "../../src/core/ids";
import { clearSettingsCache } from "../../src/core/settings";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import {
  getBoardDayAction,
  getBoardNowAction,
  getBoardWeekAction,
  searchBookingsAction,
} from "../../src/modules/bookings/actions/board-actions";
import { quoteCart } from "../../src/modules/catalog/pricing";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import { createTestDb, truncateAll } from "../helpers/db";
import {
  makeChild,
  makeCustomer,
  makeJump,
  makeLocation,
  makeProduct,
  makeStaff,
  makeZone,
} from "../helpers/factories";

// Consultas del tablero de reservas (plan de la etapa 4, paso RS5).
const testDb = createTestDb();
const { db } = testDb;
let session: StaffSession | null = null;
let modules: string[] = ["bookings"];

async function as(roleKey: string, locationIds: string[]) {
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

const NOW = new Date("2027-03-01T03:00:00Z");
const AT_15 = new Date("2027-03-03T18:00:00Z");

async function setup() {
  const location = await makeLocation(db);
  for (let weekday = 1; weekday <= 7; weekday++)
    await db
      .insert(businessHours)
      .values({ id: newId(), locationId: location, weekday, opensAt: "10:00", closesAt: "20:00" });
  const zone = await makeZone(db, location, { name: "Área principal", capacity: 60 });
  await runSlotSync(db, location, { now: NOW, from: "2027-03-01", to: "2027-03-07" });
  const jump = await makeProduct(db, { name: "1 hora" });
  await makeJump(db, jump, zone);
  const mom = await makeCustomer(db, {
    firstName: "Ana",
    lastName: "Pérez",
    documentNumber: "30111222",
    documentNormalized: "30111222",
    notes: "Alérgica al maní",
  });
  const kid = await makeChild(db, mom, { firstName: "Lucía", notes: "Epilepsia" });
  const booked = await withTransaction(
    (tx) =>
      createBooking(
        tx,
        {
          locationId: location,
          channel: "reception",
          customerId: mom,
          startsAt: AT_15,
          participantIds: [kid],
          lines: [{ productId: jump, quantity: 42 }],
          notes: "Nota interna de la reserva",
          now: NOW,
        },
        { quoteCart },
      ),
    { db },
  );
  await db.insert(slotBlocks).values({
    id: newId(),
    locationId: location,
    dateFrom: "2027-03-03",
    dateTo: "2027-03-03",
    timeFrom: "16:00",
    timeTo: "17:00",
    seats: 20,
    reason: "Cumpleaños privado",
  });
  await runSlotSync(db, location, { now: NOW, from: "2027-03-01", to: "2027-03-07" });
  return { location, zone, booked };
}

describe("getBoardDay", () => {
  it("cada franja con su capacidad, ocupado, estado, bloqueo y reservas; sin notas ni datos de salud", async () => {
    const { location, booked } = await setup();
    await as("reception", [location]);
    const result = await getBoardDayAction({ locationId: location, date: "2027-03-03" });
    if (!result.ok) throw new Error(result.message);
    const [zone] = result.data.zones;
    expect(zone.name).toBe("Área principal");
    const at15 = zone.slots.find((s) => s.time === "15:00")!;
    expect(at15).toMatchObject({
      range: "15:00 a 15:50",
      capacity: 60,
      occupied: 42,
      status: "free",
    });
    expect(at15.bookings).toEqual([
      expect.objectContaining({
        code: booked.code,
        holder: "Ana Pérez",
        persons: 42,
        products: "1 hora ×42",
        statusLabel: "Confirmada",
        balanceLabel: "A cobrar $ 420.000",
      }),
    ]);
    const at16 = zone.slots.find((s) => s.time === "16:00")!;
    expect(at16).toMatchObject({ blockedSeats: 20, blockReasons: ["Cumpleaños privado"] });
    const text = JSON.stringify(result.data);
    for (const secret of ["Alérgica", "Epilepsia", "Nota interna", "30111222"])
      expect(text).not.toContain(secret);
  });

  it("ahora y semana", async () => {
    const { location, zone } = await setup();
    await as("manager", [location]);
    const week = await getBoardWeekAction({
      locationId: location,
      zoneId: zone,
      date: "2027-03-03",
    });
    if (!week.ok) throw new Error(week.message);
    expect(week.data.weekStart).toBe("2027-03-01");
    const wednesday = week.data.days.find((d) => d.date === "2027-03-03")!;
    expect(wednesday.cells.find((c) => c.time === "15:00")).toMatchObject({
      occupied: 42,
      capacity: 60,
    });
    const now = await getBoardNowAction({ locationId: location });
    expect(now.ok).toBe(true);
  });

  it("permisos, módulo y sede: sin bookings.view, con el módulo apagado o en otra sede, no", async () => {
    const { location } = await setup();
    await as("content_editor", [location]);
    expect(await getBoardDayAction({ locationId: location, date: "2027-03-03" })).toMatchObject({
      ok: false,
      code: "unauthorized",
    });
    await as("reception", [await makeLocation(db)]);
    expect(await getBoardDayAction({ locationId: location, date: "2027-03-03" })).toMatchObject({
      ok: false,
      code: "unauthorized",
    });
    await as("reception", [location]);
    modules = [];
    expect(await getBoardDayAction({ locationId: location, date: "2027-03-03" })).toMatchObject({
      ok: false,
      code: "unauthorized",
    });
  });
});

describe("searchBookings", () => {
  it("por código o por nombre o documento del responsable; solo las sedes de quien busca", async () => {
    const { location, booked } = await setup();
    await as("reception", [location]);
    for (const q of [booked.code.toLowerCase(), "Pérez", "30111222"]) {
      const result = await searchBookingsAction({ q });
      expect(result.ok && result.data.items.map((b) => b.code)).toEqual([booked.code]);
    }
    await as("reception", [await makeLocation(db)]);
    const other = await searchBookingsAction({ q: booked.code });
    expect(other.ok && other.data.items).toEqual([]);
  });
});
