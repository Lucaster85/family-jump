import { and, asc, eq, gte, inArray, isNull, lt, lte, sql } from "drizzle-orm";
import { z } from "zod";
import { subMoney, toDbMoney } from "../money";
import { businessDate, nowUtc } from "../dates";
import type { DbExecutor } from "../db/client";
import {
  bookingItems,
  bookingParticipants,
  bookings,
  bookingSlotAllocations,
  customerParticipants,
  locations,
  participants,
  products,
  timeSlots,
} from "../db/schema";
import { newId } from "../ids";
import { addDays } from "../pricing/week-map";
import type { QuoteLineInput, QuoteResult } from "../pricing/quote";
import type { SaleChannel } from "../pricing/promotions";
import { createSale } from "../sales/service";
import { notifyConfirmed } from "./notices";
import { applyManualDiscounts, DiscountError, type ManualDiscountInput } from "../sales/discounts";
import { saleLinesFromQuote, type CatalogFacts, type ManualLineDiscount } from "../sales/snapshot";
import { getSetting } from "../settings/service";
import { dayStatus, hourOptions, HOUR_MS, type HourOption, type SlotView } from "./availability";
import { expireHeldBookings, reserveSlots } from "./capacity";
import { newBookingCode } from "./codes";
import {
  ageWarnings,
  loadBookables,
  resolveLineNeeds,
  saleChannelOf,
  type BookingChannel,
  type BookingLineInput,
  type LineNeed,
} from "./rules";
import { BookingError } from "./zones";

/**
 * Reservas (plan de la etapa 4, paso RS4): crear, vencer retenciones y consultar la disponibilidad.
 *
 * El precio sale **siempre** de `quoteCart` (`src/modules/catalog/pricing.ts`, la única forma de calcular
 * un precio para cobrar). Como `src/core` no importa módulos, la acción se la pasa a `createBooking`
 * (`deps.quoteCart`); una prueba estructural verifica que la reserva no calcula precios por su cuenta.
 */

export type QuoteCartFn = (
  db: DbExecutor,
  input: {
    lines: QuoteLineInput[];
    locationId: string;
    purchasedAt: Date;
    channel: SaleChannel;
    /** Recalcular algo ya vendido (reprogramar, descontar después). */
    alreadySold?: boolean;
  },
) => Promise<QuoteResult>;

export type BookingStatus = "pending_payment" | "confirmed" | "cancelled" | "expired";
export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  pending_payment: "Esperando el pago",
  confirmed: "Confirmada",
  cancelled: "Cancelada",
  expired: "Vencida",
};

// ── La foto del cálculo de una reserva web retenida (4.4) ───────────────────

const money = z.string().regex(/^-?\d+(\.\d{1,2})?$/);
export const quoteSnapshotSchema = z.object({
  lines: z.array(
    z.object({
      productId: z.string(),
      productName: z.string(),
      variantId: z.string().nullable(),
      variantName: z.string().nullable(),
      quantity: z.number().int(),
      price: money,
      priceSource: z.enum(["rule", "variant", "base"]),
      ruleName: z.string().nullable(),
      unitSurcharge: money,
      eventSurcharge: money,
      unitPrice: money,
      components: z.array(
        z.object({
          productId: z.string(),
          productVariantId: z.string().nullable(),
          quantity: z.string(),
        }),
      ),
      discounts: z.array(
        z.object({ promotionId: z.string(), label: z.string(), name: z.string(), amount: money }),
      ),
      total: money,
    }),
  ),
  listTotal: money,
  discountTotal: money,
  total: money,
  /** Descuentos manuales ya repartidos (desde RS7; la web no los tiene). */
  manual: z
    .array(
      z.object({
        lineIndex: z.number().int(),
        label: z.string(),
        percent: z.string().nullable(),
        amount: money,
        scope: z.enum(["item", "sale"]),
        discountGroup: z.string().nullable(),
        reason: z.string(),
        authorizedBy: z.string().nullable(),
      }),
    )
    .default([]),
});
export type QuoteSnapshot = z.infer<typeof quoteSnapshotSchema>;

// ── Lectura de datos ────────────────────────────────────────────────────────

/** Nombre, unidad de negocio e IVA de los productos de un cálculo (y de lo que va adentro de los combos). */
export async function catalogFactsOf(
  db: DbExecutor,
  quote: Pick<QuoteResult, "lines">,
): Promise<Map<string, CatalogFacts>> {
  const ids = [
    ...new Set(
      quote.lines.flatMap((line) => [line.productId, ...line.components.map((c) => c.productId)]),
    ),
  ];
  const rows = ids.length
    ? await db
        .select({
          id: products.id,
          name: products.name,
          businessUnitId: products.businessUnitId,
          vatRate: products.vatRate,
        })
        .from(products)
        .where(inArray(products.id, ids))
    : [];
  return new Map(rows.map((row) => [row.id, row]));
}

async function locationOf(db: DbExecutor, locationId: string) {
  const [row] = await db
    .select({
      id: locations.id,
      timezone: locations.timezone,
      isActive: locations.isActive,
      archivedAt: locations.archivedAt,
    })
    .from(locations)
    .where(eq(locations.id, locationId))
    .limit(1);
  if (!row || !row.isActive || row.archivedAt)
    throw new BookingError("location_not_found", "La sede elegida no está activa.");
  return row;
}

/** Minutos de la franja en curso que se siguen vendiendo en el canal (punto 8 de 2.3). */
async function channelRules(channel: BookingChannel) {
  const settings = await getSetting("business.bookings");
  return {
    settings,
    currentSlotMinutes:
      channel === "web" ? settings.webCurrentSlotMinutes : settings.receptionCurrentSlotMinutes,
  };
}

// ── Crear una reserva ───────────────────────────────────────────────────────

export interface CreateBookingInput {
  locationId: string;
  channel: BookingChannel;
  /** Opcional solo en recepción ("Sin datos"). */
  customerId: string | null;
  lines: BookingLineInput[];
  /** **Una hora de inicio** para todas las líneas (A11). */
  startsAt: Date;
  participantIds: string[];
  /** Notas internas (recepción). */
  notes?: string | null;
  /** Descuentos manuales (RS7): se aplican con `applyManualDiscounts` después de `quoteCart`. */
  discounts?: ManualDiscountInput[];
  /** Quién autorizó los descuentos (el operador o quien ingresó su PIN). */
  authorizedBy?: string | null;
  /** Web: queda retenida hasta pagar (sin venta). */
  hold?: boolean;
  now?: Date;
}

export interface CreatedBooking {
  id: string;
  code: string;
  status: BookingStatus;
  heldUntil: Date | null;
  total: string;
  persons: number;
  saleId: string | null;
  ageWarnings: string[];
  quote: QuoteResult;
}

/** Los descuentos manuales repartidos sobre lo que queda de cada línea del cálculo (sección 4.5). */
export function manualDiscountsFor(
  quote: Pick<QuoteResult, "lines">,
  discounts: readonly ManualDiscountInput[],
  authorizedBy: string | null,
): ManualLineDiscount[] {
  if (discounts.length === 0) return [];
  try {
    return applyManualDiscounts({
      lines: quote.lines,
      discounts,
      authorizedBy,
      newGroupId: newId,
    }).manual;
  } catch (error) {
    if (error instanceof DiscountError) throw new BookingError(error.code, error.message);
    throw error;
  }
}

/** El cálculo con los descuentos manuales sumados (los totales que se cobran). */
export function quoteTotal(quote: QuoteResult, manual: readonly ManualLineDiscount[] = []) {
  let total = quote.total;
  for (const discount of manual) total = toDbMoney(subMoney(total, discount.amount));
  return total;
}

/**
 * Crea una reserva **en la transacción de la acción** (U8): valida productos y reglas, calcula con
 * `quoteCart` (todas las líneas con `useAt` = la hora de inicio), ocupa las franjas y guarda la reserva,
 * sus ítems y sus participantes. En recepción queda `confirmed` con su venta; en la web, `pending_payment`
 * con la foto del cálculo y sin venta.
 */
export async function createBooking(
  db: DbExecutor,
  input: CreateBookingInput,
  deps: { quoteCart: QuoteCartFn },
): Promise<CreatedBooking> {
  const now = input.now ?? nowUtc();
  if (input.channel === "web" && (!input.customerId || !input.hold))
    throw new BookingError(
      "web_needs_customer",
      "Para reservar por la web hay que entrar con una cuenta.",
    );
  const location = await locationOf(db, input.locationId);
  const catalog = await loadBookables(
    db,
    input.lines.map((line) => line.productId),
  );
  const needs = resolveLineNeeds(input.lines, catalog, input.channel);
  const visitDate = businessDate(input.startsAt, location.timezone);

  // Participantes: de la familia del responsable.
  const children = await familyMembers(db, input.customerId, input.participantIds);
  const warnings = ageWarnings(needs, children, visitDate);
  if (input.channel === "web" && warnings.length)
    throw new BookingError("age_not_allowed", warnings[0]);

  const { settings, currentSlotMinutes } = await channelRules(input.channel);
  const quote = await deps.quoteCart(db, {
    lines: input.lines.map((line) => ({
      productId: line.productId,
      variantId: line.variantId ?? null,
      quantity: line.quantity,
      selections: line.selections,
      useAt: input.startsAt,
    })),
    locationId: input.locationId,
    purchasedAt: now,
    channel: saleChannelOf(input.channel),
  });

  const manual = manualDiscountsFor(quote, input.discounts ?? [], input.authorizedBy ?? null);
  const id = newId();
  const persons = needs.reduce((sum, need) => sum + need.persons, 0);
  const status: BookingStatus = input.hold ? "pending_payment" : "confirmed";
  const heldUntil = input.hold ? new Date(now.getTime() + settings.holdMinutes * 60_000) : null;
  const snapshot: QuoteSnapshot = { ...quote, manual };
  await db.insert(bookings).values({
    id,
    code: await newBookingCode(db),
    locationId: input.locationId,
    customerId: input.customerId,
    channel: input.channel,
    status,
    heldUntil,
    startsAt: input.startsAt,
    businessDate: visitDate,
    persons,
    quoteSnapshot: input.hold ? snapshot : null,
    notes: input.notes ?? null,
  });
  const items = needs.map((need) => ({
    id: newId(),
    bookingId: id,
    productId: need.productId,
    zoneId: need.jump.zoneId,
    startsAt: input.startsAt,
    endsAt: new Date(input.startsAt.getTime() + need.jump.slotCount * HOUR_MS),
    slotCount: need.jump.slotCount,
    persons: need.persons,
  }));
  await db.insert(bookingItems).values(items);
  await reserveSlots(
    db,
    input.locationId,
    items.map((item) => ({
      bookingItemId: item.id,
      zoneId: item.zoneId,
      startsAt: item.startsAt,
      slotCount: item.slotCount,
      persons: item.persons,
    })),
    {
      now,
      currentSlotMinutes,
      lastDate: addDays(businessDate(now, location.timezone), settings.horizonDays),
    },
  );
  if (input.participantIds.length)
    await db.insert(bookingParticipants).values(
      [...new Set(input.participantIds)].map((participantId) => ({
        id: newId(),
        bookingId: id,
        participantId,
      })),
    );

  let saleId: string | null = null;
  if (!input.hold) {
    const sale = await createSale(
      db,
      {
        locationId: input.locationId,
        bookingId: id,
        context: "booking",
        channel: "pos",
        customerId: input.customerId,
        organizationId: null,
      },
      saleLinesFromQuote(quote, await catalogFactsOf(db, quote), {
        useAt: new Map(quote.lines.map((_, index) => [index, input.startsAt])),
        manual,
      }),
      { now },
    );
    saleId = sale.id;
    await notifyConfirmed(db, id, now);
  }
  const [{ code }] = await db
    .select({ code: bookings.code })
    .from(bookings)
    .where(eq(bookings.id, id));
  return {
    id,
    code,
    status,
    heldUntil,
    total: quoteTotal(quote, manual),
    persons,
    saleId,
    ageWarnings: warnings,
    quote,
  };
}

/** Los chicos elegidos, que tienen que ser de la familia del responsable (`customer_participants`). */
export async function familyMembers(
  db: DbExecutor,
  customerId: string | null,
  participantIds: readonly string[],
) {
  const ids = [...new Set(participantIds)];
  if (ids.length === 0) return [];
  if (!customerId)
    throw new BookingError(
      "participants_without_customer",
      "Para nombrar a quién salta, elegí primero al responsable.",
    );
  const rows = await db
    .select({
      id: participants.id,
      firstName: participants.firstName,
      birthDate: participants.birthDate,
    })
    .from(customerParticipants)
    .innerJoin(participants, eq(participants.id, customerParticipants.participantId))
    .where(
      and(
        eq(customerParticipants.customerId, customerId),
        inArray(participants.id, ids),
        isNull(participants.archivedAt),
        isNull(participants.mergedIntoId),
      ),
    );
  if (rows.length !== ids.length)
    throw new BookingError("participant_not_in_family", "Uno de los chicos no es de esta familia.");
  return rows;
}

// ── Vencer retenciones ──────────────────────────────────────────────────────

/** La tarea de cada minuto: vence las reservas retenidas pasadas y libera sus franjas. */
export async function expireHolds(db: DbExecutor, now: Date = nowUtc()): Promise<number> {
  const rows = await db
    .select({ id: bookings.id })
    .from(bookings)
    .where(and(eq(bookings.status, "pending_payment"), lt(bookings.heldUntil, now)))
    .orderBy(asc(bookings.heldUntil))
    .limit(200);
  return expireHeldBookings(
    db,
    rows.map((row) => row.id),
    now,
  );
}

// ── Disponibilidad ──────────────────────────────────────────────────────────

/** Las franjas de unas zonas entre dos fechas, con lo que ocupan las retenidas vencidas. */
export async function slotViews(
  db: DbExecutor,
  params: { locationId: string; zoneIds: readonly string[]; from: string; to: string; now: Date },
): Promise<SlotView[]> {
  if (params.zoneIds.length === 0) return [];
  const rows = await db
    .select()
    .from(timeSlots)
    .where(
      and(
        eq(timeSlots.locationId, params.locationId),
        inArray(timeSlots.zoneId, [...params.zoneIds]),
        gte(timeSlots.businessDate, params.from),
        lte(timeSlots.businessDate, params.to),
      ),
    )
    .orderBy(asc(timeSlots.startsAt));
  const expired = rows.length
    ? await db
        .select({
          slotId: bookingSlotAllocations.timeSlotId,
          persons: sql<string>`SUM(${bookingSlotAllocations.persons})`,
        })
        .from(bookingSlotAllocations)
        .innerJoin(bookingItems, eq(bookingItems.id, bookingSlotAllocations.bookingItemId))
        .innerJoin(bookings, eq(bookings.id, bookingItems.bookingId))
        .where(
          and(
            inArray(
              bookingSlotAllocations.timeSlotId,
              rows.map((r) => r.id),
            ),
            eq(bookings.status, "pending_payment"),
            lt(bookings.heldUntil, params.now),
          ),
        )
        .groupBy(bookingSlotAllocations.timeSlotId)
    : [];
  const expiredBySlot = new Map(expired.map((row) => [row.slotId, Number(row.persons)]));
  return rows.map((row) => ({
    id: row.id,
    zoneId: row.zoneId,
    businessDate: row.businessDate,
    startsAt: row.startsAt,
    capacity: row.capacity,
    blockedSeats: row.blockedSeats,
    occupied: row.occupied,
    outsideHours: row.outsideHours,
    expiredHeld: expiredBySlot.get(row.id) ?? 0,
  }));
}

export interface AvailabilityInput {
  locationId: string;
  lines: BookingLineInput[];
  channel: BookingChannel;
  now?: Date;
}

/** Las horas de un día para las líneas elegidas: por hora, el estado, el libre y si se vende. */
export async function getDayAvailability(
  db: DbExecutor,
  input: AvailabilityInput & { date: string },
): Promise<{ needs: LineNeed[]; hours: HourOption[] }> {
  const now = input.now ?? nowUtc();
  const location = await locationOf(db, input.locationId);
  const needs = resolveLineNeeds(
    input.lines,
    await loadBookables(
      db,
      input.lines.map((l) => l.productId),
    ),
    input.channel,
  );
  const { settings, currentSlotMinutes } = await channelRules(input.channel);
  const zoneIds = [...new Set(needs.map((n) => n.jump.zoneId))];
  const slots = await slotViews(db, {
    locationId: input.locationId,
    zoneIds,
    from: input.date,
    to: addDays(input.date, 1),
    now,
  });
  const hours = hourOptions({
    needs,
    slots,
    now,
    currentSlotMinutes,
    lastDate: addDays(businessDate(now, location.timezone), settings.horizonDays),
  }).filter((option) => businessDate(option.startsAt, location.timezone) === input.date);
  return { needs, hours };
}

/** Los días de un mes ("AAAA-MM") con su estado para el calendario. */
export async function getMonthAvailability(
  db: DbExecutor,
  input: AvailabilityInput & { month: string },
): Promise<{ days: { date: string; status: ReturnType<typeof dayStatus> }[] }> {
  const now = input.now ?? nowUtc();
  const location = await locationOf(db, input.locationId);
  const needs = resolveLineNeeds(
    input.lines,
    await loadBookables(
      db,
      input.lines.map((l) => l.productId),
    ),
    input.channel,
  );
  const { settings, currentSlotMinutes } = await channelRules(input.channel);
  const first = `${input.month}-01`;
  const days: string[] = [];
  for (let date = first; date.startsWith(input.month); date = addDays(date, 1)) days.push(date);
  const slots = await slotViews(db, {
    locationId: input.locationId,
    zoneIds: [...new Set(needs.map((n) => n.jump.zoneId))],
    from: first,
    to: addDays(days[days.length - 1], 1),
    now,
  });
  const lastDate = addDays(businessDate(now, location.timezone), settings.horizonDays);
  const options = hourOptions({ needs, slots, now, currentSlotMinutes, lastDate });
  return {
    days: days.map((date) => ({
      date,
      status: dayStatus(
        options.filter((o) => businessDate(o.startsAt, location.timezone) === date),
      ),
    })),
  };
}
