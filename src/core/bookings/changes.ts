import { and, eq, inArray } from "drizzle-orm";
import { businessDate, localTime, nowUtc } from "../dates";
import type { DbExecutor } from "../db/client";
import { bookingItems, bookings, bookingSlotAllocations, paymentIntents } from "../db/schema";
import { compareMoney, subMoney, sumMoney, toDbMoney } from "../money";
import { addDays } from "../pricing/week-map";
import { creditSale, currentSaleOf } from "../sales/service";
import { getSetting } from "../settings/service";
import { hourOptions, HOUR_MS, type HourOption } from "./availability";
import { paymentsOfBookings } from "./board";
import { releaseSlots, reserveSlots } from "./capacity";
import { notifyCancelled, notifyReprogrammed } from "./notices";
import { bookingLinesOf, manualDiscountsOf, quoteBooking, recalculateBooking } from "./rebill";
import { slotViews, type QuoteCartFn } from "./service";
import { locationTimeZone } from "./zone-service";
import { BookingError } from "./zones";

/**
 * Cancelar y reprogramar (plan de la etapa 4, paso RS10). El dinero nunca se edita: se corrige con una nota
 * de crédito (y, si corresponde, una venta nueva).
 */

type BookingRow = typeof bookings.$inferSelect;

// ── Reglas puras ────────────────────────────────────────────────────────────

/**
 * Qué hacer con el dinero al reprogramar (puro):
 * - **Sin cobros:** acreditar y vender de nuevo, cambie o no el precio.
 * - **Pagada y el nuevo total mayor:** acreditar y vender de nuevo (queda "A cobrar" la diferencia).
 * - **Pagada y el nuevo total igual o menor:** no se emite nada (sin devolución).
 * - Con cobros que no cubren la venta vigente (queda saldo): se factura el precio nuevo si cambió.
 */
export function shouldRebill(params: {
  currentTotal: string;
  newTotal: string;
  payments: readonly string[];
}): boolean {
  if (params.payments.length === 0) return true;
  const paid = sumMoney([...params.payments]);
  if (compareMoney(paid, params.currentTotal) >= 0)
    return compareMoney(params.newTotal, params.currentTotal) > 0;
  return compareMoney(params.newTotal, params.currentTotal) !== 0;
}

export interface CustomerReprogramFacts {
  status: string;
  /** Los cobros cubren la venta vigente. */
  paid: boolean;
  startsAt: Date;
  now: Date;
  hoursBefore: number;
  timesUsed: number;
  maxTimes: number;
}

/** Por qué el cliente no puede reprogramar desde el portal, o `null` si puede (punto 4 de 2.3). */
export function customerReprogramBlocker(facts: CustomerReprogramFacts): string | null {
  if (facts.status !== "confirmed" || !facts.paid)
    return "Solo se cambian las reservas confirmadas y pagadas. Pedile el cambio a recepción.";
  if (facts.startsAt.getTime() - facts.now.getTime() < facts.hoursBefore * HOUR_MS)
    return `El cambio se hace hasta ${facts.hoursBefore} horas antes. Escribinos.`;
  if (facts.timesUsed >= facts.maxTimes)
    return "Ya cambiaste esta reserva todas las veces posibles. Escribinos.";
  return null;
}

/** "Mismo precio", "+$ 2.000" o "−$ 1.000" (con `format`). */
export function priceDifference(
  currentTotal: string,
  newTotal: string,
  format: (amount: string) => string,
): string {
  const sign = compareMoney(newTotal, currentTotal);
  if (sign === 0) return "Mismo precio";
  return sign > 0
    ? `+${format(toDbMoney(subMoney(newTotal, currentTotal)))}`
    : `−${format(toDbMoney(subMoney(currentTotal, newTotal)))}`;
}

// ── Lectura ─────────────────────────────────────────────────────────────────

/** El total de la venta vigente y los cobros de una reserva. */
export async function moneyOf(db: DbExecutor, bookingId: string) {
  const [sale, payments] = await Promise.all([
    currentSaleOf(db, bookingId),
    paymentsOfBookings(db, [bookingId]),
  ]);
  const currentTotal = sale?.total ?? "0.00";
  const amounts = payments.map((p) => p.amount);
  return {
    sale,
    currentTotal,
    payments: amounts,
    paid: amounts.length > 0 && compareMoney(sumMoney(amounts), currentTotal) >= 0,
  };
}

async function activeItems(db: DbExecutor, bookingId: string) {
  return db
    .select()
    .from(bookingItems)
    .where(and(eq(bookingItems.bookingId, bookingId), eq(bookingItems.status, "active")));
}

/**
 * Las horas de un día a las que puede pasar una reserva (los mismos productos y personas). Lo que ocupa
 * la propia reserva cuenta como libre (se libera al moverse).
 */
export async function reprogramHours(
  db: DbExecutor,
  booking: BookingRow,
  params: { date: string; by: "staff" | "customer"; now?: Date },
): Promise<HourOption[]> {
  const now = params.now ?? nowUtc();
  const items = await activeItems(db, booking.id);
  const timeZone = await locationTimeZone(db, booking.locationId);
  const settings = await getSetting("business.bookings");
  const own = items.length
    ? await db
        .select({
          slotId: bookingSlotAllocations.timeSlotId,
          persons: bookingSlotAllocations.persons,
        })
        .from(bookingSlotAllocations)
        .where(
          inArray(
            bookingSlotAllocations.bookingItemId,
            items.map((item) => item.id),
          ),
        )
    : [];
  const slots = (
    await slotViews(db, {
      locationId: booking.locationId,
      zoneIds: [...new Set(items.map((item) => item.zoneId))],
      from: params.date,
      to: addDays(params.date, 1),
      now,
    })
  ).map((slot) => ({
    ...slot,
    occupied: Math.max(
      0,
      slot.occupied -
        own.filter((a) => a.slotId === slot.id).reduce((sum, a) => sum + a.persons, 0),
    ),
  }));
  return hourOptions({
    needs: items.map((item) => ({
      jump: { zoneId: item.zoneId, slotCount: item.slotCount } as never,
      persons: item.persons,
    })),
    slots,
    now,
    currentSlotMinutes:
      params.by === "customer"
        ? settings.webCurrentSlotMinutes
        : settings.receptionCurrentSlotMinutes,
    lastDate: addDays(businessDate(now, timeZone), settings.horizonDays),
  }).filter(
    (option) =>
      businessDate(option.startsAt, timeZone) === params.date &&
      option.startsAt.getTime() !== booking.startsAt.getTime(),
  );
}

/** Lo que costaría la reserva a otra hora (mismos productos y descuentos manuales). */
export async function totalAt(
  db: DbExecutor,
  booking: BookingRow,
  startsAt: Date,
  quoteCart: QuoteCartFn,
): Promise<string> {
  const sale = await currentSaleOf(db, booking.id);
  const { total } = await quoteBooking(db, booking, {
    lines: await bookingLinesOf(db, booking),
    startsAt,
    discounts: sale ? await manualDiscountsOf(db, sale.id) : [],
    authorizedBy: null,
    quoteCart,
  });
  return total;
}

/** Las horas de un día con lo que costaría cada una (para comparar), en la zona de la sede. */
export async function reprogramOptions(
  db: DbExecutor,
  booking: BookingRow,
  params: { date: string; by: "staff" | "customer"; quoteCart: QuoteCartFn; now?: Date },
) {
  const hours = await reprogramHours(db, booking, params);
  const timeZone = await locationTimeZone(db, booking.locationId);
  const { currentTotal } = await moneyOf(db, booking.id);
  const options = [];
  for (const hour of hours) {
    const total = hour.sellable
      ? await totalAt(db, booking, hour.startsAt, params.quoteCart)
      : null;
    options.push({
      value: hour.startsAt.toISOString(),
      time: localTime(hour.startsAt, timeZone),
      status: hour.status,
      sellable: hour.sellable,
      reason: hour.reason,
      total,
    });
  }
  return { currentTotal, options };
}

// ── Cancelar ────────────────────────────────────────────────────────────────

/**
 * Cancela una reserva **en la transacción de la acción**: libera las franjas y acredita la venta vigente
 * con el motivo. Sin cobros el saldo queda en cero ("Sin cargo"); con cobros queda "A devolver $X".
 */
export async function cancelBooking(
  db: DbExecutor,
  booking: BookingRow,
  params: { reason: string; now?: Date },
) {
  const now = params.now ?? nowUtc();
  if (booking.status !== "confirmed" && booking.status !== "pending_payment")
    throw new BookingError("booking_closed", "Esa reserva ya está cancelada o vencida.");
  await releaseSlots(db, [booking.id]);
  const sale = await currentSaleOf(db, booking.id);
  const credit = sale
    ? await creditSale(db, { saleId: sale.id, reason: params.reason, now })
    : null;
  await db
    .update(bookings)
    .set({ status: "cancelled", cancelledAt: now, cancelReason: params.reason })
    .where(eq(bookings.id, booking.id));
  await db
    .update(bookingItems)
    .set({ status: "cancelled" })
    .where(eq(bookingItems.bookingId, booking.id));
  await db
    .update(paymentIntents)
    .set({ status: "cancelled" })
    .where(and(eq(paymentIntents.bookingId, booking.id), eq(paymentIntents.status, "pending")));
  await notifyCancelled(db, booking.id, booking.status === "confirmed");
  return { creditNumber: credit?.number ?? null };
}

// ── Reprogramar ─────────────────────────────────────────────────────────────

/**
 * Pasa una reserva confirmada a otra hora o día, con los mismos productos, personas y participantes, **en
 * una sola transacción**: bloquea juntas las franjas viejas y nuevas (en el orden de 4.3), libera las
 * viejas, ocupa las nuevas y vuelve a calcular con `quoteCart`.
 */
export async function reprogramBooking(
  db: DbExecutor,
  booking: BookingRow,
  params: {
    startsAt: Date;
    by: "staff" | "customer";
    quoteCart: QuoteCartFn;
    now?: Date;
  },
) {
  const now = params.now ?? nowUtc();
  if (booking.status !== "confirmed")
    throw new BookingError("booking_not_confirmed", "Solo se reprograma una reserva confirmada.");
  if (params.startsAt.getTime() === booking.startsAt.getTime())
    throw new BookingError("same_time", "Esa es la hora que ya tiene la reserva.");
  const items = await activeItems(db, booking.id);
  const settings = await getSetting("business.bookings");
  const timeZone = await locationTimeZone(db, booking.locationId);
  const money = await moneyOf(db, booking.id);
  const lines = await bookingLinesOf(db, booking);
  const discounts = money.sale ? await manualDiscountsOf(db, money.sale.id) : [];

  await reserveSlots(
    db,
    booking.locationId,
    items.map((item) => ({
      bookingItemId: item.id,
      zoneId: item.zoneId,
      startsAt: params.startsAt,
      slotCount: item.slotCount,
      persons: item.persons,
    })),
    {
      now,
      currentSlotMinutes:
        params.by === "customer"
          ? settings.webCurrentSlotMinutes
          : settings.receptionCurrentSlotMinutes,
      lastDate: addDays(businessDate(now, timeZone), settings.horizonDays),
      releaseBookingIds: [booking.id],
    },
  );

  const recalculation = {
    lines,
    startsAt: params.startsAt,
    discounts,
    authorizedBy: null,
    quoteCart: params.quoteCart,
  };
  const { total } = await quoteBooking(db, booking, recalculation);
  const rebill = shouldRebill({
    currentTotal: money.currentTotal,
    newTotal: total,
    payments: money.payments,
  });
  if (rebill)
    await recalculateBooking(db, booking, { ...recalculation, reason: "Reprogramada", now });

  for (const item of items)
    await db
      .update(bookingItems)
      .set({
        startsAt: params.startsAt,
        endsAt: new Date(params.startsAt.getTime() + item.slotCount * HOUR_MS),
      })
      .where(eq(bookingItems.id, item.id));
  await db
    .update(bookings)
    .set({
      startsAt: params.startsAt,
      businessDate: businessDate(params.startsAt, timeZone),
      reprogramCount: booking.reprogramCount + 1,
      customerReprogramCount: booking.customerReprogramCount + (params.by === "customer" ? 1 : 0),
    })
    .where(eq(bookings.id, booking.id));
  await notifyReprogrammed(db, booking.id, now);
  return { previousTotal: money.currentTotal, newTotal: total, rebilled: rebill };
}
