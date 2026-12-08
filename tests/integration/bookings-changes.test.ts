import { asc, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import {
  createBooking,
  reprogramBooking,
  runSlotSync,
  setPaymentsReader,
} from "../../src/core/bookings";
import {
  auditLog,
  bookings,
  bookingSlotAllocations,
  businessHours,
  payments,
  products,
  saleDiscounts,
  saleItems,
  sales,
  timeSlots,
  users,
} from "../../src/core/db/schema";
import { withTransaction } from "../../src/core/db/transaction";
import { newId } from "../../src/core/ids";
import { currentSaleOf } from "../../src/core/sales/service";
import { bookingBalance } from "../../src/core/sales/balance";
import { clearSettingsCache, setSetting } from "../../src/core/settings";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import {
  cancelBookingAction,
  quoteReprogramAction,
  reprogramBookingAction,
} from "../../src/modules/bookings/actions/change-actions";
import {
  quoteMyReprogramAction,
  reprogramMyBookingAction,
} from "../../src/modules/bookings/actions/portal-actions";
import { quoteCart } from "../../src/modules/catalog/pricing";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import { createTestDb, truncateAll } from "../helpers/db";
import {
  makeCustomer,
  makeJump,
  makeLocation,
  makeProduct,
  makePromotion,
  makeStaff,
  makeZone,
} from "../helpers/factories";

// Cancelar y reprogramar (plan de la etapa 4, paso RS10): los ejemplos de 4.4 y las reglas del portal.
const testDb = createTestDb();
const { db } = testDb;
let session: StaffSession | null = null;
let userId: string | null = null;
let keys = 0;
const key = () => ({ idempotencyKey: `k-${++keys}-${newId()}` });

beforeEach(async () => {
  await truncateAll(testDb);
  await applyPermissionDefaults(db);
  await setSetting("platform.modules", ["bookings"], null, db);
  clearSettingsCache();
  setPaymentsReader();
  session = null;
  userId = null;
  setActionRuntime({
    getDb: () => db,
    getStaffSession: async () => session,
    getCustomerSession: async () => (userId ? { userId, name: "x", email: "x@x.com" } : null),
    getAuthContext: (s): AuthContext => ({
      session: s,
      getPermissions: (id) => getEffectivePermissions(db, id),
      isModuleEnabled: async (module) => module === "bookings",
    }),
    getClientIp: async () => "200.3.3.3",
    getStaffSecret: () => "secreto",
  });
});
afterAll(async () => {
  setActionRuntime();
  setPaymentsReader();
  await testDb.pool.end();
});

/** Un día a `days` de hoy, a una hora local de Argentina. */
function at(days: number, hour: number): Date {
  const local = new Date(Date.now() - 3 * 3_600_000);
  return new Date(
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + days, hour + 3),
  );
}
const DAY = (instant: Date) =>
  new Date(instant.getTime() - 3 * 3_600_000).toISOString().slice(0, 10);

async function setup(options: { capacity?: number; promo?: boolean } = {}) {
  const location = await makeLocation(db);
  for (let weekday = 1; weekday <= 7; weekday++)
    await db
      .insert(businessHours)
      .values({ id: newId(), locationId: location, weekday, opensAt: "10:00", closesAt: "20:00" });
  const zone = await makeZone(db, location, { capacity: options.capacity ?? 20 });
  const jump = await makeProduct(db, { name: "1 hora", basePrice: "10000.00" });
  await makeJump(db, jump, zone);
  if (options.promo) await makePromotion(db, [jump], { timeFrom: "15:00", timeTo: "16:00" });
  await runSlotSync(db, location);
  const reception = await makeStaff(db, "reception");
  return { location, zone, jump, reception };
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

async function customerWithAccount() {
  const id = newId();
  await db.insert(users).values({ id, name: "Ana", email: `${id}@x.com`, emailVerified: true });
  const customer = await makeCustomer(db, { userId: id });
  return { userId: id, customer };
}

async function book(
  location: string,
  jump: string,
  options: { startsAt: Date; customer?: string | null; quantity?: number; discount?: number },
) {
  const created = await withTransaction(
    (tx) =>
      createBooking(
        tx,
        {
          locationId: location,
          channel: "reception",
          customerId: options.customer ?? null,
          startsAt: options.startsAt,
          participantIds: [],
          lines: [{ productId: jump, quantity: options.quantity ?? 2 }],
          discounts: options.discount
            ? [
                {
                  scope: "sale",
                  lineIndex: null,
                  kind: "percent",
                  value: String(options.discount),
                  reason: "Cumpleaños",
                },
              ]
            : [],
        },
        { quoteCart },
      ),
    { db },
  );
  const [row] = await db.select().from(bookings).where(eq(bookings.code, created.code));
  return row;
}

async function pay(bookingId: string) {
  const sale = (await currentSaleOf(db, bookingId))!;
  await db.insert(payments).values({
    id: newId(),
    saleId: sale.id,
    bookingId,
    amount: sale.total,
    method: "online",
    businessDate: sale.businessDate,
    paidAt: new Date(),
  });
}

const documents = async (bookingId: string) =>
  (await db.select().from(sales).where(eq(sales.bookingId, bookingId)).orderBy(asc(sales.id))).map(
    (doc) => [doc.kind, doc.total] as const,
  );

async function balance(bookingId: string) {
  const docs = await db.select().from(sales).where(eq(sales.bookingId, bookingId));
  const paid = await db.select().from(payments).where(eq(payments.bookingId, bookingId));
  return bookingBalance(docs, paid).label;
}

const occupied = async (startsAt: Date) =>
  (await db.select().from(timeSlots).where(eq(timeSlots.startsAt, startsAt)))[0].occupied;

describe("cancelar", () => {
  it("sin cobros libera los lugares, acredita la venta y queda sin cargo", async () => {
    const { location, jump, reception } = await setup();
    const booking = await book(location, jump, { startsAt: at(3, 15) });
    operate(reception, location);
    expect(await cancelBookingAction({ code: booking.code, reason: "" }, key())).toMatchObject({
      ok: false,
    });
    const result = await cancelBookingAction({ code: booking.code, reason: "Se enfermó" }, key());
    expect(result).toMatchObject({ ok: true });
    expect(await documents(booking.id)).toEqual([
      ["sale", "20000.00"],
      ["credit", "-20000.00"],
    ]);
    expect(await balance(booking.id)).toBe("Sin cargo");
    expect(await occupied(at(3, 15))).toBe(0);
    expect(await db.select().from(bookingSlotAllocations)).toHaveLength(0);
    const [row] = await db.select().from(bookings).where(eq(bookings.id, booking.id));
    expect(row).toMatchObject({ status: "cancelled", cancelReason: "Se enfermó" });
    const [entry] = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, "booking.cancelled"));
    expect(entry).toMatchObject({ entityId: booking.id, reason: "Se enfermó" });
    // Una cancelada no se cancela dos veces ni se reprograma.
    expect(
      await cancelBookingAction({ code: booking.code, reason: "Otra vez" }, key()),
    ).toMatchObject({ ok: false, code: "booking_closed" });
    expect(
      await reprogramBookingAction(
        { code: booking.code, startsAt: at(3, 17).toISOString() },
        key(),
      ),
    ).toMatchObject({ ok: false, code: "booking_not_confirmed" });
  });

  it("pagada queda para devolver", async () => {
    const { location, jump, reception } = await setup();
    const booking = await book(location, jump, { startsAt: at(3, 15) });
    await pay(booking.id);
    operate(reception, location);
    await cancelBookingAction({ code: booking.code, reason: "No vienen" }, key());
    expect(await balance(booking.id)).toMatch("A devolver");
  });

  it("exige sesión y una sede propia", async () => {
    const { location, jump, reception } = await setup();
    const booking = await book(location, jump, { startsAt: at(3, 15) });
    expect(await cancelBookingAction({ code: booking.code, reason: "x" }, key())).toMatchObject({
      ok: false,
      code: "unauthorized",
    });
    operate(reception, newId());
    expect(await cancelBookingAction({ code: booking.code, reason: "x" }, key())).toMatchObject({
      ok: false,
    });
    expect(await documents(booking.id)).toHaveLength(1);
  });
});

describe("reprogramar en el sistema interno", () => {
  it("sin pagar: libera la hora vieja y deja nota de crédito y venta nueva (ejemplo de 4.4)", async () => {
    const { location, jump, reception } = await setup({ promo: true });
    const booking = await book(location, jump, { startsAt: at(3, 15) });
    const before = await db.select().from(saleItems);
    operate(reception, location);

    const quote = await quoteReprogramAction({ code: booking.code, date: DAY(at(3, 15)) });
    if (!quote.ok) throw new Error(quote.message);
    expect(quote.data.some((o) => o.value === at(3, 15).toISOString())).toBe(false);
    expect(quote.data.find((o) => o.value === at(3, 17).toISOString())?.note).toMatch(/^\+/);

    const result = await reprogramBookingAction(
      { code: booking.code, startsAt: at(3, 17).toISOString() },
      key(),
    );
    expect(result).toMatchObject({ ok: true });
    expect(await documents(booking.id)).toEqual([
      ["sale", "10000.00"],
      ["credit", "-10000.00"],
      ["sale", "20000.00"],
    ]);
    expect(await balance(booking.id)).toMatch("A cobrar");
    expect(await occupied(at(3, 15))).toBe(0);
    expect(await occupied(at(3, 17))).toBe(2);
    // Ninguna línea anterior cambió: solo se agregan.
    for (const line of before)
      expect(await db.select().from(saleItems).where(eq(saleItems.id, line.id))).toEqual([line]);
    const [row] = await db.select().from(bookings).where(eq(bookings.id, booking.id));
    expect(row).toMatchObject({ reprogramCount: 1, customerReprogramCount: 0 });
    expect(row.startsAt).toEqual(at(3, 17));
    const [entry] = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, "booking.reprogrammed"));
    expect(entry.before).toMatchObject({ total: "10000.00" });
    expect(entry.after).toMatchObject({ total: "20000.00", rebilled: true });
  });

  it("pagada con 2x1 a un horario sin promo: queda a cobrar solo la diferencia", async () => {
    const { location, jump, reception } = await setup({ promo: true });
    const booking = await book(location, jump, { startsAt: at(3, 15) });
    await pay(booking.id);
    operate(reception, location);
    await reprogramBookingAction({ code: booking.code, startsAt: at(3, 17).toISOString() }, key());
    expect(await documents(booking.id)).toHaveLength(3);
    expect(await balance(booking.id)).toMatch(/A cobrar.*10\.000/);
  });

  it("pagada a un horario más barato: no emite nada y sigue pagada", async () => {
    const { location, jump, reception } = await setup({ promo: true });
    const booking = await book(location, jump, { startsAt: at(3, 17) });
    await pay(booking.id);
    operate(reception, location);
    await reprogramBookingAction({ code: booking.code, startsAt: at(3, 15).toISOString() }, key());
    expect(await documents(booking.id)).toEqual([["sale", "20000.00"]]);
    expect(await balance(booking.id)).toBe("Pagada");
  });

  it("conserva el descuento manual y quién lo autorizó queda en la venta nueva", async () => {
    const { location, jump, reception } = await setup();
    const booking = await book(location, jump, { startsAt: at(3, 15), discount: 10 });
    operate(reception, location);
    await reprogramBookingAction({ code: booking.code, startsAt: at(4, 17).toISOString() }, key());
    const sale = (await currentSaleOf(db, booking.id))!;
    expect(sale.total).toBe("18000.00");
    expect(await db.select().from(saleDiscounts).where(eq(saleDiscounts.saleId, sale.id))).toEqual([
      expect.objectContaining({ reason: "Cumpleaños", amount: "2000.00" }),
    ]);
  });

  it("lo ya vendido se reprograma aunque el producto se haya archivado", async () => {
    const { location, jump, reception } = await setup();
    const booking = await book(location, jump, { startsAt: at(3, 15) });
    await db.update(products).set({ archivedAt: new Date() }).where(eq(products.id, jump));
    operate(reception, location);
    expect(
      await reprogramBookingAction(
        { code: booking.code, startsAt: at(3, 17).toISOString() },
        key(),
      ),
    ).toMatchObject({ ok: true });
  });

  it("a una hora llena no pasa y no queda nada a medias", async () => {
    const { location, jump, reception } = await setup({ capacity: 4 });
    const booking = await book(location, jump, { startsAt: at(3, 15) });
    await book(location, jump, { startsAt: at(3, 17), quantity: 3 });
    operate(reception, location);
    expect(
      await reprogramBookingAction(
        { code: booking.code, startsAt: at(3, 17).toISOString() },
        key(),
      ),
    ).toMatchObject({ ok: false });
    expect(await documents(booking.id)).toHaveLength(1);
    expect(await occupied(at(3, 15))).toBe(2);
    expect(await occupied(at(3, 17))).toBe(3);
  });

  it("cortada a propósito: no queda la nota de crédito sin la venta nueva", async () => {
    const { location, jump } = await setup({ promo: true });
    const booking = await book(location, jump, { startsAt: at(3, 15) });
    await expect(
      withTransaction(
        async (tx) => {
          await reprogramBooking(tx, booking, {
            startsAt: at(3, 17),
            by: "staff",
            quoteCart,
          });
          throw new Error("corte");
        },
        { db },
      ),
    ).rejects.toThrow("corte");
    expect(await documents(booking.id)).toEqual([["sale", "10000.00"]]);
    expect(await occupied(at(3, 15))).toBe(2);
    expect(await occupied(at(3, 17))).toBe(0);
  });

  it("dos reprogramaciones cruzadas en paralelo no se traban", async () => {
    const { location, jump, reception } = await setup();
    const first = await book(location, jump, { startsAt: at(3, 15) });
    const second = await book(location, jump, { startsAt: at(3, 17) });
    operate(reception, location);
    const results = await Promise.all([
      reprogramBookingAction({ code: first.code, startsAt: at(3, 17).toISOString() }, key()),
      reprogramBookingAction({ code: second.code, startsAt: at(3, 15).toISOString() }, key()),
    ]);
    expect(results.map((r) => r.ok)).toEqual([true, true]);
    expect(await occupied(at(3, 15))).toBe(2);
    expect(await occupied(at(3, 17))).toBe(2);
  });
});

describe("reprogramar desde Mis reservas", () => {
  it("cambia una propia paga a una hora que no cuesta más", async () => {
    const { location, jump } = await setup({ promo: true });
    const ana = await customerWithAccount();
    const booking = await book(location, jump, { startsAt: at(3, 17), customer: ana.customer });
    await pay(booking.id);
    userId = ana.userId;
    const result = await reprogramMyBookingAction(
      { code: booking.code, startsAt: at(4, 17).toISOString() },
      key(),
    );
    expect(result).toMatchObject({ ok: true });
    const [row] = await db.select().from(bookings).where(eq(bookings.id, booking.id));
    expect(row).toMatchObject({ reprogramCount: 1, customerReprogramCount: 1 });
    // Por defecto puede cambiarla dos veces.
    const move = (days: number) =>
      reprogramMyBookingAction({ code: booking.code, startsAt: at(days, 17).toISOString() }, key());
    expect(await move(5)).toMatchObject({ ok: true });
    expect(await move(6)).toMatchObject({ ok: false, code: "reprogram_not_allowed" });
  });

  it("no deja pasar a una hora más cara y dice cuánto", async () => {
    const { location, jump } = await setup({ promo: true });
    const ana = await customerWithAccount();
    const booking = await book(location, jump, { startsAt: at(3, 15), customer: ana.customer });
    await pay(booking.id);
    userId = ana.userId;
    const quote = await quoteMyReprogramAction({ code: booking.code, date: DAY(at(3, 15)) });
    if (!quote.ok) throw new Error(quote.message);
    expect(quote.data.find((o) => o.value === at(3, 17).toISOString())).toMatchObject({
      sellable: false,
      note: "Cuesta más: pedíselo a recepción",
    });
    const result = await reprogramMyBookingAction(
      { code: booking.code, startsAt: at(3, 17).toISOString() },
      key(),
    );
    expect(result).toMatchObject({ ok: false, code: "reprogram_pricier" });
    if (!result.ok) expect(result.message).toMatch(/10\.000 más/);
    expect(await documents(booking.id)).toHaveLength(1);
  });

  it("no deja: sin pagar, con menos de 24 horas ni la reserva de otro", async () => {
    const { location, jump } = await setup();
    const ana = await customerWithAccount();
    const otro = await customerWithAccount();
    const unpaid = await book(location, jump, { startsAt: at(3, 15), customer: ana.customer });
    // 23 horas antes: se usa una reserva paga corrida a mano en la fila.
    const soon = await book(location, jump, { startsAt: at(3, 17), customer: ana.customer });
    await pay(soon.id);
    await db
      .update(bookings)
      .set({ startsAt: new Date(Date.now() + 23 * 3_600_000) })
      .where(eq(bookings.id, soon.id));
    const theirs = await book(location, jump, { startsAt: at(3, 16), customer: otro.customer });
    await pay(theirs.id);
    userId = ana.userId;
    for (const [code, expected] of [
      [unpaid.code, "reprogram_not_allowed"],
      [soon.code, "reprogram_not_allowed"],
      [theirs.code, "booking_not_found"],
    ]) {
      expect(
        await reprogramMyBookingAction({ code, startsAt: at(4, 15).toISOString() }, key()),
      ).toMatchObject({ ok: false, code: expected });
      expect(await quoteMyReprogramAction({ code, date: DAY(at(4, 15)) })).toMatchObject({
        ok: false,
        code: expected,
      });
    }
  });
});
