import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import { createBooking, getDayAvailability, runSlotSync } from "../../src/core/bookings";
import {
  auditLog,
  bookings,
  businessHours,
  calendarExceptions,
  jobs,
  notificationsLog,
  payments,
  sales,
  slotBlocks,
  timeSlots,
} from "../../src/core/db/schema";
import { withTransaction } from "../../src/core/db/transaction";
import { newId } from "../../src/core/ids";
import { clearSettingsCache, setSetting } from "../../src/core/settings";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import {
  liftSlotBlockAction,
  saveSlotBlockAction,
} from "../../src/modules/bookings/actions/block-actions";
import {
  bulkCancelBookingsAction,
  bulkReprogramBookingsAction,
  closeDayWithBookingsAction,
  getClosureAffectedAction,
} from "../../src/modules/bookings/actions/closing-actions";
import { quoteCart } from "../../src/modules/catalog/pricing";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import { createTestDb, truncateAll } from "../helpers/db";
import {
  makeCustomer,
  makeJump,
  makeLocation,
  makeProduct,
  makeStaff,
  makeZone,
} from "../helpers/factories";

// Cerrar un día con reservas (plan de la etapa 4, paso RS12).
const testDb = createTestDb();
const { db } = testDb;
let session: StaffSession | null = null;

beforeEach(async () => {
  await truncateAll(testDb);
  await applyPermissionDefaults(db);
  await setSetting("platform.modules", ["bookings"], null, db);
  clearSettingsCache();
  session = null;
  setActionRuntime({
    getDb: () => db,
    getStaffSession: async () => session,
    getCustomerSession: async () => null,
    getAuthContext: (s): AuthContext => ({
      session: s,
      getPermissions: (id) => getEffectivePermissions(db, id),
      isModuleEnabled: async () => true,
    }),
    getClientIp: async () => "127.0.0.1",
    getStaffSecret: () => "secreto",
  });
});
afterAll(async () => {
  setActionRuntime();
  await testDb.pool.end();
});

/** Un día a `days` de hoy, a una hora local de Argentina. */
function at(days: number, hour: number): Date {
  const local = new Date(Date.now() - 3 * 3_600_000);
  return new Date(
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + days, hour + 3),
  );
}
const dayOf = (days: number) =>
  new Date(at(days, 12).getTime() - 3 * 3_600_000).toISOString().slice(0, 10);

async function setup() {
  const location = await makeLocation(db);
  for (let weekday = 1; weekday <= 7; weekday++)
    await db
      .insert(businessHours)
      .values({ id: newId(), locationId: location, weekday, opensAt: "10:00", closesAt: "20:00" });
  const zone = await makeZone(db, location, { capacity: 10 });
  const jump = await makeProduct(db, { name: "1 hora", basePrice: "10000.00" });
  await makeJump(db, jump, zone);
  await runSlotSync(db, location);
  const manager = await makeStaff(db, "manager");
  const reception = await makeStaff(db, "reception");
  return { location, zone, jump, manager, reception };
}

function operate(staffMemberId: string, locationId: string) {
  session = {
    staffMemberId,
    userId: null,
    isSuperadmin: false,
    method: "pin",
    locationIds: [locationId],
    deviceId: null,
  };
}

async function book(
  location: string,
  jump: string,
  startsAt: Date,
  quantity = 2,
  customerId: string | null = null,
) {
  const created = await withTransaction(
    (tx) =>
      createBooking(
        tx,
        {
          locationId: location,
          channel: "reception",
          customerId,
          startsAt,
          participantIds: [],
          lines: [{ productId: jump, quantity }],
        },
        { quoteCart },
      ),
    { db },
  );
  const [row] = await db.select().from(bookings).where(eq(bookings.id, created.id));
  return row;
}

const scope = (locationId: string, days = 3) => ({
  locationId,
  date: dayOf(days),
  zoneId: null,
  timeFrom: null,
  timeTo: null,
});
const reload = async (id: string) =>
  (await db.select().from(bookings).where(eq(bookings.id, id)))[0];

describe("cerrar un día con reservas", () => {
  it("lista las afectadas, crea el día cerrado y no se vende más", async () => {
    const { location, jump, manager } = await setup();
    const customer = await makeCustomer(db, { firstName: "Ana", lastName: "Prueba" });
    const first = await book(location, jump, at(3, 15), 2, customer);
    const second = await book(location, jump, at(3, 17));
    await book(location, jump, at(4, 15));
    operate(manager, location);

    const affected = await getClosureAffectedAction(scope(location));
    if (!affected.ok) throw new Error(affected.message);
    expect(affected.data.map((b) => b.code)).toEqual([first.code, second.code]);
    expect(affected.data[0]).toMatchObject({
      customerName: "Ana Prueba",
      paid: false,
      time: "15:00",
    });

    // Repetirlo no duplica nada.
    for (let i = 0; i < 2; i++)
      expect(
        await closeDayWithBookingsAction({ ...scope(location), reason: "Corte de luz" }),
      ).toMatchObject({ ok: true });
    expect(await db.select().from(calendarExceptions)).toEqual([
      expect.objectContaining({ date: dayOf(3), type: "closed", description: "Corte de luz" }),
    ]);
    const slots = await db
      .select()
      .from(timeSlots)
      .where(eq(timeSlots.businessDate, dayOf(3)));
    // Quedan solo las franjas con reservas, marcadas fuera de horario.
    expect(slots.map((s) => s.outsideHours)).toEqual([true, true]);
    const availability = await getDayAvailability(db, {
      locationId: location,
      date: dayOf(3),
      lines: [{ productId: jump, quantity: 1 }],
      channel: "reception",
    });
    expect(availability.hours.filter((o) => o.sellable)).toEqual([]);
    expect(
      await db.select().from(auditLog).where(eq(auditLog.action, "bookings.day_closed")),
    ).toHaveLength(2);
  });

  it("un tramo de una zona queda como bloqueo y solo afecta esas horas", async () => {
    const { location, zone, jump, manager } = await setup();
    await book(location, jump, at(3, 15));
    const late = await book(location, jump, at(3, 18));
    operate(manager, location);
    const range = { ...scope(location), zoneId: zone, timeFrom: "17:00", timeTo: "20:00" };
    const affected = await getClosureAffectedAction(range);
    if (!affected.ok) throw new Error(affected.message);
    expect(affected.data.map((b) => b.code)).toEqual([late.code]);
    for (let i = 0; i < 2; i++)
      await closeDayWithBookingsAction({ ...range, reason: "Mantenimiento" });
    expect(await db.select().from(slotBlocks)).toHaveLength(1);
    const [slot] = await db
      .select()
      .from(timeSlots)
      .where(and(eq(timeSlots.zoneId, zone), eq(timeSlots.startsAt, at(3, 18))));
    expect(slot.blockedSeats).toBe(slot.capacity);
  });

  it("pasa las que entran, deja las que no y una que falla no frena al resto", async () => {
    const { location, jump, manager } = await setup();
    const customer = await makeCustomer(db, { email: "ana@ejemplo.com" });
    const fits = await book(location, jump, at(3, 15), 2, customer);
    const full = await book(location, jump, at(3, 17), 4);
    const other = await book(location, jump, at(3, 18), 2);
    // El día de destino a las 17 solo quedan 2 lugares.
    await book(location, jump, at(4, 17), 8);
    operate(manager, location);
    await closeDayWithBookingsAction({ ...scope(location), reason: "Corte de luz" });

    const input = {
      locationId: location,
      codes: [fits.code, full.code, "NOEXISTE", other.code],
      date: dayOf(4),
    };
    const moved = await bulkReprogramBookingsAction(input);
    if (!moved.ok) throw new Error(moved.message);
    expect(moved.data.map((r) => [r.code, r.ok])).toEqual([
      [fits.code, true],
      [full.code, false],
      ["NOEXISTE", false],
      [other.code, true],
    ]);
    expect((await reload(fits.id)).businessDate).toBe(dayOf(4));
    expect((await reload(fits.id)).startsAt).toEqual(at(4, 15));
    expect((await reload(full.id)).businessDate).toBe(dayOf(3));
    expect(
      await db.select().from(auditLog).where(eq(auditLog.action, "booking.reprogrammed")),
    ).toHaveLength(2);
    const logged = await db
      .select()
      .from(notificationsLog)
      .where(eq(notificationsLog.template, "booking-reprogrammed"));
    expect(logged.map((n) => n.relatedId)).toEqual([fits.id]);

    // Repetir el pedido no las mueve otra vez.
    const again = await bulkReprogramBookingsAction(input);
    if (!again.ok) throw new Error(again.message);
    expect(again.data[0]).toMatchObject({ ok: true, message: "Ya estaba en ese día." });
    expect((await reload(fits.id)).reprogramCount).toBe(1);
  });

  it("cancela en bloque; las pagadas quedan para devolver", async () => {
    const { location, jump, manager } = await setup();
    const paid = await book(location, jump, at(3, 15), 2, await makeCustomer(db, {}));
    const [sale] = await db.select().from(sales).where(eq(sales.bookingId, paid.id));
    await db.insert(payments).values({
      id: newId(),
      saleId: sale.id,
      bookingId: paid.id,
      amount: sale.total,
      method: "online",
      businessDate: sale.businessDate,
      paidAt: new Date(),
    });
    const unpaid = await book(location, jump, at(3, 17));
    operate(manager, location);
    await closeDayWithBookingsAction({ ...scope(location), reason: "Corte de luz" });
    const input = { locationId: location, codes: [paid.code, unpaid.code], reason: "Corte de luz" };
    const result = await bulkCancelBookingsAction(input);
    if (!result.ok) throw new Error(result.message);
    expect(result.data.map((r) => r.ok)).toEqual([true, true]);
    expect((await reload(paid.id)).status).toBe("cancelled");
    expect((await db.select().from(sales)).filter((s) => s.kind === "credit")).toHaveLength(2);
    expect(await db.select().from(jobs).where(eq(jobs.type, "bookings.reminder"))).toHaveLength(0);
    const again = await bulkCancelBookingsAction(input);
    if (!again.ok) throw new Error(again.message);
    expect(again.data.map((r) => r.message)).toEqual([
      "Ya estaba cancelada.",
      "Ya estaba cancelada.",
    ]);
  });

  it("exige el permiso de aforo y una sede propia; nada de otra sede entra en el bloque", async () => {
    const { location, jump, manager, reception } = await setup();
    const booking = await book(location, jump, at(3, 15));
    operate(reception, location);
    expect(await getClosureAffectedAction(scope(location))).toMatchObject({ ok: false });
    expect(await closeDayWithBookingsAction({ ...scope(location), reason: "x" })).toMatchObject({
      ok: false,
    });
    expect(
      await bulkCancelBookingsAction({ locationId: location, codes: [booking.code], reason: "x" }),
    ).toMatchObject({ ok: false });

    const elsewhere = await makeLocation(db);
    operate(manager, elsewhere);
    expect(await closeDayWithBookingsAction({ ...scope(location), reason: "x" })).toMatchObject({
      ok: false,
    });
    const crossed = await bulkCancelBookingsAction({
      locationId: elsewhere,
      codes: [booking.code],
      reason: "x",
    });
    if (crossed.ok) expect(crossed.data[0].ok).toBe(false);
    expect((await reload(booking.id)).status).toBe("confirmed");
  });

  it("un bloqueo de otra sede no se crea ni se levanta", async () => {
    const { location, manager } = await setup();
    const elsewhere = await makeLocation(db);
    const block = {
      locationId: location,
      dateFrom: dayOf(3),
      dateTo: dayOf(3),
      seats: null,
      reason: "Evento",
    };
    operate(manager, elsewhere);
    expect(await saveSlotBlockAction({ block })).toMatchObject({ ok: false });
    expect(await db.select().from(slotBlocks)).toHaveLength(0);
    operate(manager, location);
    const saved = await saveSlotBlockAction({ block });
    if (!saved.ok) throw new Error(saved.message);
    operate(manager, elsewhere);
    expect(await liftSlotBlockAction({ id: saved.data.id })).toMatchObject({ ok: false });
    const [row] = await db.select().from(slotBlocks);
    expect(row.archivedAt).toBeNull();
  });
});
