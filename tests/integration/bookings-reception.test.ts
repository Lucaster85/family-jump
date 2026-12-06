import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import { runSlotSync } from "../../src/core/bookings";
import { bookingParticipants, bookings, businessHours, sales } from "../../src/core/db/schema";
import { newId } from "../../src/core/ids";
import { clearSettingsCache } from "../../src/core/settings";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import {
  createReceptionBookingAction,
  getBookingFamilyAction,
  getReceptionAvailabilityAction,
  quoteReceptionBookingAction,
  updateBookingNotesAction,
  updateBookingParticipantsAction,
} from "../../src/modules/bookings/actions/reception-actions";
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

// Carga rápida en recepción (plan de la etapa 4, paso RS6).
const testDb = createTestDb();
const { db } = testDb;
let session: StaffSession | null = null;
let modules: string[] = ["bookings", "consents"];
let keys = 0;

async function as(roleKey: string, locationIds: string[], method: "password" | "pin" = "pin") {
  session = {
    staffMemberId: await makeStaff(db, roleKey),
    userId: null,
    isSuperadmin: false,
    method,
    locationIds,
  };
}

beforeEach(async () => {
  await truncateAll(testDb);
  await applyPermissionDefaults(db);
  clearSettingsCache();
  session = null;
  modules = ["bookings", "consents"];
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

/** Una sede abierta de 0 a 24 (así "ahora" siempre tiene turnos) con su salto de 1 hora. */
async function setup() {
  const location = await makeLocation(db);
  for (let weekday = 1; weekday <= 7; weekday++)
    await db
      .insert(businessHours)
      .values({ id: newId(), locationId: location, weekday, opensAt: "00:00", closesAt: "23:59" });
  const zone = await makeZone(db, location, { name: "Área principal", capacity: 60 });
  const jump = await makeProduct(db, { name: "1 hora", basePrice: "10000.00" });
  await makeJump(db, jump, zone);
  const socks = await makeProduct(db, { name: "Medias", type: "resale", basePrice: "3500.00" });
  // Las franjas se generan con anticipación (la tarea diaria): así existe también la que está en curso.
  await runSlotSync(db, location, { now: new Date(Date.now() - 2 * 3_600_000) });
  return { location, zone, jump, socks };
}

/**
 * `next`: mañana a las 15 de Buenos Aires (siempre tiene turno). `current`: la hora en punto que empezó
 * (la sede abre de 0 a 24, así que hay turno salvo a las 23).
 */
function hours() {
  const now = Date.now();
  const localNow = new Date(now - 3 * 3_600_000);
  const tomorrow = new Date(
    Date.UTC(localNow.getUTCFullYear(), localNow.getUTCMonth(), localNow.getUTCDate() + 1, 18),
  );
  const current = new Date(Math.floor(now / 3_600_000) * 3_600_000);
  return {
    next: tomorrow,
    current,
    minutesIn: (now - current.getTime()) / 60_000,
    hasCurrent: localNow.getUTCHours() < 23,
  };
}

const create = (input: Record<string, unknown>) =>
  createReceptionBookingAction(input as never, { idempotencyKey: `k-${keys++}` });

describe("createReceptionBooking", () => {
  it("un cliente que vuelve con dos chicos y medias: confirmada, a cobrar en el local", async () => {
    const { location, jump, socks } = await setup();
    const mom = await makeCustomer(db);
    const a = await makeChild(db, mom, { firstName: "Lucía" });
    const b = await makeChild(db, mom, { firstName: "Tomás" });
    await as("reception", [location]);
    const result = await create({
      locationId: location,
      customerId: mom,
      startsAt: hours().next.toISOString(),
      lines: [
        { productId: jump, quantity: 2 },
        { productId: socks, quantity: 2 },
      ],
      participantIds: [a, b],
    });
    expect(result).toMatchObject({
      ok: true,
      data: { total: "27000.00", balanceLabel: "A cobrar $ 27.000 en el local" },
    });
    const [row] = await db.select().from(bookings);
    expect(row).toMatchObject({ status: "confirmed", channel: "reception", persons: 2 });
    expect(await db.select().from(bookingParticipants)).toHaveLength(2);
  });

  it("«Sin datos» con 3 personas y por teléfono", async () => {
    const { location, jump } = await setup();
    await as("reception", [location]);
    const result = await create({
      locationId: location,
      customerId: null,
      channel: "phone",
      startsAt: hours().next.toISOString(),
      lines: [{ productId: jump, quantity: 3 }],
    });
    expect(result.ok).toBe(true);
    const [row] = await db.select().from(bookings);
    expect(row).toMatchObject({ customerId: null, channel: "phone", persons: 3 });
  });

  it("un doble toque crea una sola reserva (idempotente)", async () => {
    const { location, jump } = await setup();
    await as("reception", [location]);
    const input = {
      locationId: location,
      customerId: null,
      startsAt: hours().next.toISOString(),
      lines: [{ productId: jump, quantity: 1 }],
    };
    const [a, b] = await Promise.all([
      createReceptionBookingAction(input as never, { idempotencyKey: "doble" }),
      createReceptionBookingAction(input as never, { idempotencyKey: "doble" }),
    ]);
    expect(a.ok || b.ok).toBe(true);
    expect(await db.select().from(bookings)).toHaveLength(1);
    expect(await db.select().from(sales)).toHaveLength(1);
  });

  it("los chicos de otra familia no", async () => {
    const { location, jump } = await setup();
    const mom = await makeCustomer(db);
    const other = await makeChild(db, await makeCustomer(db));
    await as("reception", [location]);
    expect(
      await create({
        locationId: location,
        customerId: mom,
        startsAt: hours().next.toISOString(),
        lines: [{ productId: jump, quantity: 1 }],
        participantIds: [other],
      }),
    ).toMatchObject({ ok: false, code: "participant_not_in_family" });
  });

  it("la franja en curso se vende hasta 20 minutos después de empezar", async () => {
    const { location, jump } = await setup();
    await as("reception", [location]);
    const { current, minutesIn, hasCurrent } = hours();
    if (!hasCurrent) return;
    const result = await create({
      locationId: location,
      customerId: null,
      startsAt: current.toISOString(),
      lines: [{ productId: jump, quantity: 1 }],
    });
    if (minutesIn < 19) expect(result.ok).toBe(true);
    else if (minutesIn > 21) expect(result).toMatchObject({ ok: false, code: "slot_started" });
  });

  it("permisos, módulo y sede", async () => {
    const { location, jump } = await setup();
    const input = {
      locationId: location,
      customerId: null,
      startsAt: hours().next.toISOString(),
      lines: [{ productId: jump, quantity: 1 }],
    };
    await as("content_editor", [location], "password");
    expect(await create(input)).toMatchObject({ ok: false, code: "unauthorized" });
    await as("reception", [await makeLocation(db)]);
    expect(await create(input)).toMatchObject({ ok: false, code: "unauthorized" });
    await as("reception", [location]);
    modules = ["consents"];
    expect(await create(input)).toMatchObject({ ok: false, code: "unauthorized" });
  });
});

describe("consultas de recepción", () => {
  it("horas del día y el resumen del servidor con el precio y su origen", async () => {
    const { location, jump } = await setup();
    await as("reception", [location]);
    const date = new Date(hours().next.getTime() - 3 * 3_600_000).toISOString().slice(0, 10);
    // (mañana)
    const day = await getReceptionAvailabilityAction({
      locationId: location,
      date,
      lines: [{ productId: jump, quantity: 2 }],
    });
    expect(day.ok && day.data.length).toBeGreaterThan(0);
    const quote = await quoteReceptionBookingAction({
      locationId: location,
      startsAt: hours().next.toISOString(),
      lines: [{ productId: jump, quantity: 2 }],
      customerId: null,
    });
    expect(quote).toMatchObject({
      ok: true,
      data: { total: "20000.00", persons: 2, lines: [{ priceSource: "Precio base" }] },
    });
  });

  it("la familia con el estado del consentimiento, sin notas", async () => {
    const { location } = await setup();
    const mom = await makeCustomer(db);
    await makeChild(db, mom, { firstName: "Lucía", notes: "Asma" });
    await as("reception", [location]);
    const family = await getBookingFamilyAction({ customerId: mom });
    expect(family.ok && family.data.map((m) => m.firstName)).toEqual(["Lucía"]);
    expect(JSON.stringify(family)).not.toContain("Asma");
  });
});

describe("participantes y notas", () => {
  it("se cambian en una reserva confirmada; no más que las personas; de la familia", async () => {
    const { location, jump } = await setup();
    const mom = await makeCustomer(db);
    const a = await makeChild(db, mom);
    const b = await makeChild(db, mom);
    await as("reception", [location]);
    const created = await create({
      locationId: location,
      customerId: mom,
      startsAt: hours().next.toISOString(),
      lines: [{ productId: jump, quantity: 1 }],
    });
    if (!created.ok) throw new Error(created.message);
    const code = created.data.code;
    expect((await updateBookingParticipantsAction({ code, participantIds: [a] })).ok).toBe(true);
    expect(await updateBookingParticipantsAction({ code, participantIds: [a, b] })).toMatchObject({
      ok: false,
      code: "too_many_participants",
    });
    expect((await updateBookingNotesAction({ code, notes: "Viene con abuela" })).ok).toBe(true);
    const [row] = await db.select().from(bookings).where(eq(bookings.code, code));
    expect(row.notes).toBe("Viene con abuela");
    await as("reception", [await makeLocation(db)]);
    expect(await updateBookingNotesAction({ code, notes: "x" })).toMatchObject({
      ok: false,
      code: "booking_not_found",
    });
  });
});
