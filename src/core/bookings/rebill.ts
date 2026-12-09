import { and, asc, eq, isNull } from "drizzle-orm";
import type { DbExecutor } from "../db/client";
import { bookings, saleDiscounts, saleItems } from "../db/schema";
import { nowUtc } from "../dates";
import { compareMoney, formatMoney, subMoney, sumMoney, toDbMoney } from "../money";
import type { QuoteLineInput, QuoteResult } from "../pricing/quote";
import type { ManualDiscountInput } from "../sales/discounts";
import { currentSaleOf, rebillBooking } from "../sales/service";
import { saleLinesFromQuote } from "../sales/snapshot";
import { paymentsOfBookings } from "./board";
import { loadBookables, saleChannelOf, type BookingChannel } from "./rules";
import {
  catalogFactsOf,
  manualDiscountsFor,
  quoteSnapshotSchema,
  quoteTotal,
  type QuoteCartFn,
} from "./service";
import { BookingError } from "./zones";

/**
 * Recalcular lo que cobra una reserva (plan de la etapa 4, secciones 4.4 y 4.5): el **único camino** para
 * cambiar su precio (un descuento después, reprogramar) es acreditar la venta vigente y crear una nueva con
 * el cálculo nuevo (`rebillBooking`). El precio sale de `quoteCart` con `useAt` = la hora de la visita y
 * `purchasedAt` = el momento de la compra original (la ventana de venta de una promo sigue valiendo).
 */

type BookingRow = typeof bookings.$inferSelect;

/** Las líneas de la reserva (producto, variante, cantidad y lo elegido en cada combo). */
export async function bookingLinesOf(
  db: DbExecutor,
  booking: BookingRow,
): Promise<QuoteLineInput[]> {
  const current = await currentSaleOf(db, booking.id);
  let raw: {
    productId: string;
    variantId: string | null;
    quantity: number;
    children: { productId: string; variantId: string | null }[];
  }[];
  if (current) {
    const items = await db
      .select()
      .from(saleItems)
      .where(eq(saleItems.saleId, current.id))
      .orderBy(asc(saleItems.createdAt), asc(saleItems.id));
    raw = items
      .filter((item) => !item.parentItemId)
      .map((item) => ({
        productId: item.productId,
        variantId: item.productVariantId,
        quantity: item.quantity,
        children: items
          .filter((child) => child.parentItemId === item.id)
          .map((child) => ({ productId: child.productId, variantId: child.productVariantId })),
      }));
  } else {
    const snapshot = quoteSnapshotSchema.safeParse(booking.quoteSnapshot);
    if (!snapshot.success)
      throw new BookingError("no_lines", "No encontramos qué se reservó: no se puede recalcular.");
    raw = snapshot.data.lines.map((line) => ({
      productId: line.productId,
      variantId: line.variantId,
      quantity: line.quantity,
      children: line.components.map((c) => ({
        productId: c.productId,
        variantId: c.productVariantId,
      })),
    }));
  }
  const catalog = await loadBookables(
    db,
    raw.map((line) => line.productId),
  );
  return raw.map((line) => {
    const product = catalog.get(line.productId);
    if (!product?.groups.length || line.children.length === 0)
      return { productId: line.productId, variantId: line.variantId, quantity: line.quantity };
    // Lo elegido en cada grupo: las opciones cuyo producto (y variante) está entre los componentes.
    const selections: Record<string, string[]> = {};
    for (const group of product.groups) {
      const chosen = group.options.filter((option) =>
        line.children.some(
          (child) =>
            child.productId === option.productId &&
            (option.productVariantId === null || option.productVariantId === child.variantId),
        ),
      );
      if (chosen.length) selections[group.id] = chosen.map((option) => option.id);
    }
    return {
      productId: line.productId,
      variantId: line.variantId,
      quantity: line.quantity,
      selections,
    };
  });
}

/** Los descuentos manuales de la venta vigente, como se pidieron (para volver a aplicarlos). */
export async function manualDiscountsOf(
  db: DbExecutor,
  saleId: string,
): Promise<ManualDiscountInput[]> {
  const items = await db
    .select({ id: saleItems.id })
    .from(saleItems)
    .where(and(eq(saleItems.saleId, saleId), isNull(saleItems.parentItemId)))
    .orderBy(asc(saleItems.createdAt), asc(saleItems.id));
  const rows = await db
    .select()
    .from(saleDiscounts)
    .where(and(eq(saleDiscounts.saleId, saleId), eq(saleDiscounts.kind, "manual")))
    .orderBy(asc(saleDiscounts.createdAt), asc(saleDiscounts.id));
  const result: ManualDiscountInput[] = [];
  const groups = new Map<string, typeof rows>();
  for (const row of rows) {
    if (row.scope === "sale" && row.discountGroup) {
      groups.set(row.discountGroup, [...(groups.get(row.discountGroup) ?? []), row]);
      continue;
    }
    result.push({
      scope: "item",
      lineIndex: items.findIndex((item) => item.id === row.saleItemId),
      kind: row.percent ? "percent" : "amount",
      value: row.percent ?? row.amount,
      reason: row.reason ?? "",
      authorizedBy: row.authorizedBy,
    });
  }
  for (const parts of groups.values()) {
    const first = parts[0];
    const total = parts.reduce((sum, part) => sum + Number(part.amount), 0);
    result.push({
      scope: "sale",
      lineIndex: null,
      kind: first.percent ? "percent" : "amount",
      value: first.percent ?? total.toFixed(2),
      reason: first.reason ?? "",
      authorizedBy: first.authorizedBy,
    });
  }
  return result;
}

/** Calcula (sin guardar) lo que costaría la reserva con estas líneas, hora y descuentos. */
export async function quoteBooking(
  db: DbExecutor,
  booking: BookingRow,
  params: {
    lines: QuoteLineInput[];
    startsAt: Date;
    discounts: ManualDiscountInput[];
    authorizedBy: string | null;
    quoteCart: QuoteCartFn;
  },
): Promise<{ quote: QuoteResult; manual: ReturnType<typeof manualDiscountsFor>; total: string }> {
  const quote = await params.quoteCart(db, {
    lines: params.lines.map((line) => ({ ...line, useAt: params.startsAt })),
    locationId: booking.locationId,
    purchasedAt: booking.createdAt,
    channel: saleChannelOf(booking.channel as BookingChannel),
    alreadySold: true,
  });
  const manual = manualDiscountsFor(quote, params.discounts, params.authorizedBy);
  return { quote, manual, total: quoteTotal(quote, manual) };
}

/**
 * Acredita la venta vigente y crea una venta nueva con el cálculo nuevo. Devuelve los documentos. La
 * reserva tiene que estar confirmada.
 */
export async function recalculateBooking(
  db: DbExecutor,
  booking: BookingRow,
  params: {
    lines: QuoteLineInput[];
    startsAt: Date;
    discounts: ManualDiscountInput[];
    authorizedBy: string | null;
    reason: string;
    quoteCart: QuoteCartFn;
    now?: Date;
  },
) {
  const { quote, manual, total } = await quoteBooking(db, booking, params);
  const result = await rebillBooking(db, {
    bookingId: booking.id,
    header: {
      locationId: booking.locationId,
      bookingId: booking.id,
      context: "booking",
      channel: booking.channel === "web" ? "web" : "pos",
      customerId: booking.customerId,
      organizationId: booking.organizationId,
    },
    lines: saleLinesFromQuote(quote, await catalogFactsOf(db, quote), {
      useAt: new Map(quote.lines.map((_, index) => [index, params.startsAt])),
      manual,
    }),
    reason: params.reason,
    now: params.now ?? nowUtc(),
  });
  return { ...result, total };
}

/** Lo cobrado de una reserva y lo que vale su venta vigente. */
async function paidAndSold(db: DbExecutor, bookingId: string) {
  const payments = await paymentsOfBookings(db, [bookingId]);
  const sale = await currentSaleOf(db, bookingId);
  return {
    hasPayments: payments.length > 0,
    paid: sumMoney(payments.map((payment) => payment.amount)),
    sale,
  };
}

/**
 * Con cobros, un descuento solo baja **lo que falta cobrar** (decidido el 2026-12-08): nunca deja plata
 * para devolver ni, si los precios cambiaron, más para cobrar que antes.
 */
export async function assertDiscountFits(db: DbExecutor, bookingId: string, newTotal: string) {
  const { hasPayments, paid, sale } = await paidAndSold(db, bookingId);
  if (!hasPayments || !sale) return;
  if (compareMoney(newTotal, paid) < 0)
    throw new BookingError(
      "discount_over_pending",
      `Ese descuento supera lo que falta cobrar (${formatMoney(toDbMoney(subMoney(sale.total, paid)))}).`,
    );
  if (compareMoney(newTotal, sale.total) >= 0)
    throw new BookingError(
      "discount_without_effect",
      "Con los precios de hoy, ese descuento no baja lo que falta cobrar.",
    );
}

/**
 * Un descuento después de crear la venta (sección 4.5): solo en una reserva confirmada **sin cobros**.
 * Se suma a los manuales que ya tenía (uno a toda la reserva reemplaza al anterior) y se recalcula.
 */
export async function setBookingDiscount(
  db: DbExecutor,
  booking: BookingRow,
  params: {
    discount: ManualDiscountInput;
    authorizedBy: string | null;
    quoteCart: QuoteCartFn;
    now?: Date;
  },
) {
  const { lines, discounts } = await discountPlan(db, booking, params.discount);
  const recalculation = {
    lines,
    startsAt: booking.startsAt,
    discounts,
    authorizedBy: params.authorizedBy,
    quoteCart: params.quoteCart,
  };
  const { total } = await quoteBooking(db, booking, recalculation);
  await assertDiscountFits(db, booking.id, total);
  return recalculateBooking(db, booking, {
    ...recalculation,
    reason: "Descuento",
    now: params.now,
  });
}

/** Las líneas y los descuentos que quedarían con el descuento nuevo (valida que se pueda). */
export async function discountPlan(
  db: DbExecutor,
  booking: BookingRow,
  discount: ManualDiscountInput,
) {
  if (booking.status !== "confirmed")
    throw new BookingError("booking_not_confirmed", "Solo se descuenta una reserva confirmada.");
  const money = await paidAndSold(db, booking.id);
  if (money.hasPayments && money.sale && compareMoney(money.paid, money.sale.total) >= 0)
    throw new BookingError(
      "booking_paid",
      "La reserva ya está pagada: no queda nada para descontar.",
    );
  const current = await currentSaleOf(db, booking.id);
  if (!current) throw new BookingError("no_sale", "La reserva no tiene venta vigente.");
  const existing = await manualDiscountsOf(db, current.id);
  const discounts =
    discount.scope === "sale"
      ? [...existing.filter((d) => d.scope !== "sale"), discount]
      : [...existing, discount];
  return { lines: await bookingLinesOf(db, booking), discounts };
}
