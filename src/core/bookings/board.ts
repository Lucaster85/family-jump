import { and, asc, desc, eq, gte, inArray, isNull, lte, notInArray, sql } from "drizzle-orm";
import { searchCustomers } from "../customers/search";
import { businessDate, localTime, nowUtc } from "../dates";
import type { DbExecutor } from "../db/client";
import {
  bookingItems,
  bookings,
  bookingSlotAllocations,
  customers,
  locations,
  payments,
  saleItems,
  sales,
  timeSlots,
  zones,
} from "../db/schema";
import { addDays, weekStartOf } from "../pricing/week-map";
import { bookingBalance } from "../sales/balance";
import { slotStatus, type SlotStatus } from "./availability";
import { RELEASED_STATUSES } from "./capacity";
import { isBookingCode } from "./codes";
import { quoteSnapshotSchema, BOOKING_STATUS_LABELS, type BookingStatus } from "./service";
import { blockCovers, jumpRangeText } from "./slots";
import { activeBlocks } from "./sync";
import type { ZoneColor } from "./zones";

/**
 * Consultas del tablero de reservas (plan de la etapa 4, paso RS5). Cada una devuelve el **estado
 * completo** de lo que muestra (`02`, 5.d, regla 3). Nunca devuelven notas internas ni datos de salud de
 * clientes y chicos: solo el nombre del responsable.
 */

export interface BookingSummary {
  id: string;
  code: string;
  /** Nombre y apellido del responsable, o "Sin datos". */
  holder: string;
  persons: number;
  /** "1 hora ×2 · Medias ×2". */
  products: string;
  status: BookingStatus;
  statusLabel: string;
  /** "A cobrar $ 20.000", "Pagada", "A devolver $ 20.000" o "Sin cargo". */
  balanceLabel: string;
  balanceState: ReturnType<typeof bookingBalance>["state"];
  startsAt: Date;
}

/** Cobros de unas reservas. */
export type PaymentsOf = (
  db: DbExecutor,
  bookingIds: readonly string[],
) => Promise<{ bookingId: string; amount: string }[]>;
/** Los cobros de unas reservas, de la tabla de cobros (RS8). */
const readPayments: PaymentsOf = async (db, bookingIds) => {
  if (bookingIds.length === 0) return [];
  const rows = await db
    .select({ bookingId: payments.bookingId, amount: payments.amount })
    .from(payments)
    .where(inArray(payments.bookingId, [...bookingIds]));
  return rows.map((row) => ({ bookingId: row.bookingId ?? "", amount: row.amount }));
};
let paymentsOf: PaymentsOf = readPayments;
/** Solo para las pruebas: simula cobros. Sin argumento, vuelve a la tabla de cobros. */
export function setPaymentsReader(reader?: PaymentsOf) {
  paymentsOf = reader ?? readPayments;
}

/** Los cobros de unas reservas (vacío hasta que exista el pago, RS8). */
export function paymentsOfBookings(db: DbExecutor, bookingIds: readonly string[]) {
  return paymentsOf(db, bookingIds);
}

const productText = (lines: { name: string; quantity: number }[]) =>
  lines.map((line) => `${line.name} ×${line.quantity}`).join(" · ");

/** Resúmenes de reservas: responsable, productos, estado y saldo. */
export async function summarizeBookings(
  db: DbExecutor,
  ids: readonly string[],
): Promise<Map<string, BookingSummary>> {
  const result = new Map<string, BookingSummary>();
  if (ids.length === 0) return result;
  const unique = [...new Set(ids)];
  const [rows, docs, payments] = await Promise.all([
    db
      .select({
        id: bookings.id,
        code: bookings.code,
        persons: bookings.persons,
        status: bookings.status,
        startsAt: bookings.startsAt,
        quoteSnapshot: bookings.quoteSnapshot,
        firstName: customers.firstName,
        lastName: customers.lastName,
      })
      .from(bookings)
      .leftJoin(customers, eq(customers.id, bookings.customerId))
      .where(inArray(bookings.id, unique)),
    db
      .select({
        id: sales.id,
        bookingId: sales.bookingId,
        kind: sales.kind,
        number: sales.number,
        total: sales.total,
      })
      .from(sales)
      .where(inArray(sales.bookingId, unique)),
    paymentsOf(db, unique),
  ]);
  // Productos: los de la venta vigente o, en una retenida, los de la foto del cálculo.
  const credited = new Set(
    (
      await (docs.length
        ? db
            .select({ creditsSaleId: sales.creditsSaleId })
            .from(sales)
            .where(
              inArray(
                sales.creditsSaleId,
                docs.map((d) => d.id),
              ),
            )
        : Promise.resolve([]))
    ).map((row) => row.creditsSaleId),
  );
  // La venta vigente de cada reserva; en una cancelada, la última (para que se vea qué era).
  const currentSaleIds = unique.flatMap((bookingId) => {
    const own = docs.filter((d) => d.bookingId === bookingId && d.kind === "sale");
    const latest = (list: typeof own) => [...list].sort((a, b) => b.number - a.number)[0]?.id;
    const chosen = latest(own.filter((d) => !credited.has(d.id))) ?? latest(own);
    return chosen ? [chosen] : [];
  });
  const lineRows = currentSaleIds.length
    ? await db
        .select({
          saleId: saleItems.saleId,
          name: saleItems.productName,
          quantity: saleItems.quantity,
        })
        .from(saleItems)
        .where(and(inArray(saleItems.saleId, currentSaleIds), isNull(saleItems.parentItemId)))
        .orderBy(asc(saleItems.createdAt), asc(saleItems.id))
    : [];
  for (const row of rows) {
    const bookingDocs = docs.filter((d) => d.bookingId === row.id);
    const current = bookingDocs.find((d) => currentSaleIds.includes(d.id));
    let products = "";
    if (current)
      products = productText(
        lineRows
          .filter((line) => line.saleId === current.id)
          .map((line) => ({ name: line.name, quantity: line.quantity })),
      );
    else {
      const snapshot = quoteSnapshotSchema.safeParse(row.quoteSnapshot);
      if (snapshot.success)
        products = productText(
          snapshot.data.lines.map((l) => ({ name: l.productName, quantity: l.quantity })),
        );
    }
    const balance = bookingBalance(
      bookingDocs,
      payments.filter((p) => p.bookingId === row.id),
    );
    result.set(row.id, {
      id: row.id,
      code: row.code,
      holder: row.firstName ? `${row.firstName} ${row.lastName}` : "Sin datos",
      persons: row.persons,
      products,
      status: row.status as BookingStatus,
      statusLabel: BOOKING_STATUS_LABELS[row.status as BookingStatus] ?? row.status,
      balanceLabel: balance.label,
      balanceState: balance.state,
      startsAt: row.startsAt,
    });
  }
  return result;
}

async function locationFacts(db: DbExecutor, locationId: string) {
  const [row] = await db
    .select({ id: locations.id, timezone: locations.timezone })
    .from(locations)
    .where(eq(locations.id, locationId))
    .limit(1);
  return row ?? null;
}

async function zonesOf(db: DbExecutor, locationId: string) {
  return db
    .select({ id: zones.id, name: zones.name, color: zones.color })
    .from(zones)
    .where(and(eq(zones.locationId, locationId), isNull(zones.archivedAt)))
    .orderBy(asc(zones.position));
}

export interface BoardSlot {
  id: string;
  time: string;
  /** "15:00 a 15:50". */
  range: string;
  startsAt: Date;
  capacity: number;
  blockedSeats: number;
  occupied: number;
  status: SlotStatus;
  blockReasons: string[];
  bookings: (BookingSummary & { slotPersons: number })[];
}

/** El día: por zona, sus franjas con capacidad, bloqueado, ocupado, estado y sus reservas. */
export async function getBoardDay(
  db: DbExecutor,
  params: { locationId: string; date: string; now?: Date },
) {
  const now = params.now ?? nowUtc();
  const location = await locationFacts(db, params.locationId);
  if (!location) return { date: params.date, zones: [] };
  const zoneRows = await zonesOf(db, params.locationId);
  const slots = await db
    .select()
    .from(timeSlots)
    .where(
      and(eq(timeSlots.locationId, params.locationId), eq(timeSlots.businessDate, params.date)),
    )
    .orderBy(asc(timeSlots.startsAt));
  const allocations = slots.length
    ? await db
        .select({
          slotId: bookingSlotAllocations.timeSlotId,
          bookingId: bookingItems.bookingId,
          persons: bookingSlotAllocations.persons,
          status: bookings.status,
          heldUntil: bookings.heldUntil,
        })
        .from(bookingSlotAllocations)
        .innerJoin(bookingItems, eq(bookingItems.id, bookingSlotAllocations.bookingItemId))
        .innerJoin(bookings, eq(bookings.id, bookingItems.bookingId))
        .where(
          and(
            inArray(
              bookingSlotAllocations.timeSlotId,
              slots.map((s) => s.id),
            ),
            notInArray(bookings.status, [...RELEASED_STATUSES]),
          ),
        )
    : [];
  const expiredHeld = new Map<string, number>();
  const summaries = await summarizeBookings(
    db,
    allocations.map((a) => a.bookingId),
  );
  // Una retenida vencida deja de contar aunque la tarea todavía no la haya limpiado (U2).
  const expiredAllocations = allocations.filter(
    (a) => a.status === "pending_payment" && a.heldUntil !== null && a.heldUntil < now,
  );
  for (const a of expiredAllocations)
    expiredHeld.set(a.slotId, (expiredHeld.get(a.slotId) ?? 0) + a.persons);
  const blocks = await activeBlocks(db, params.locationId, params.date, params.date);
  return {
    date: params.date,
    zones: zoneRows.map((zone) => ({
      id: zone.id,
      name: zone.name,
      color: zone.color as ZoneColor,
      slots: slots
        .filter((slot) => slot.zoneId === zone.id)
        .map((slot): BoardSlot => {
          const time = localTime(slot.startsAt, location.timezone);
          const here = allocations.filter((a) => a.slotId === slot.id);
          return {
            id: slot.id,
            time,
            range: jumpRangeText(time, slot.turnoverMinutes),
            startsAt: slot.startsAt,
            capacity: slot.capacity,
            blockedSeats: slot.blockedSeats,
            occupied: Math.max(0, slot.occupied - (expiredHeld.get(slot.id) ?? 0)),
            status: slotStatus({
              ...slot,
              expiredHeld: expiredHeld.get(slot.id) ?? 0,
            }),
            blockReasons: blocks
              .filter((b) =>
                blockCovers(b, { zoneId: zone.id, businessDate: slot.businessDate, time }),
              )
              .map((b) => b.reason ?? ""),
            bookings: here
              .filter((a) => !expiredAllocations.includes(a))
              .map((a) => ({ ...summaries.get(a.bookingId)!, slotPersons: a.persons }))
              .filter((b) => b.id),
          };
        }),
    })),
  };
}

/** La semana de una zona: por día y hora, la ocupación y el estado. */
export async function getBoardWeek(
  db: DbExecutor,
  params: { locationId: string; zoneId: string; date: string },
) {
  const location = await locationFacts(db, params.locationId);
  const monday = weekStartOf(params.date);
  const sunday = addDays(monday, 6);
  const slots = location
    ? await db
        .select()
        .from(timeSlots)
        .where(
          and(
            eq(timeSlots.locationId, params.locationId),
            eq(timeSlots.zoneId, params.zoneId),
            gte(timeSlots.businessDate, monday),
            lte(timeSlots.businessDate, sunday),
          ),
        )
        .orderBy(asc(timeSlots.startsAt))
    : [];
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  return {
    weekStart: monday,
    days: days.map((date) => ({
      date,
      cells: slots
        .filter((slot) => slot.businessDate === date)
        .map((slot) => ({
          time: localTime(slot.startsAt, location!.timezone),
          occupied: slot.occupied,
          capacity: slot.capacity - slot.blockedSeats,
          status: slotStatus({ ...slot, expiredHeld: 0 }),
        })),
    })),
  };
}

/** Ahora: por zona, la franja en curso y la próxima, con lo reservado y la capacidad. */
export async function getBoardNow(db: DbExecutor, params: { locationId: string; now?: Date }) {
  const now = params.now ?? nowUtc();
  const location = await locationFacts(db, params.locationId);
  if (!location) return { zones: [] };
  const today = businessDate(now, location.timezone);
  const zoneRows = await zonesOf(db, params.locationId);
  const slots = await db
    .select()
    .from(timeSlots)
    .where(
      and(
        eq(timeSlots.locationId, params.locationId),
        gte(timeSlots.businessDate, today),
        lte(timeSlots.businessDate, addDays(today, 1)),
        gte(timeSlots.endsAt, now),
      ),
    )
    .orderBy(asc(timeSlots.startsAt));
  const view = (slot: (typeof slots)[number] | undefined) =>
    slot
      ? {
          id: slot.id,
          time: localTime(slot.startsAt, location.timezone),
          range: jumpRangeText(localTime(slot.startsAt, location.timezone), slot.turnoverMinutes),
          occupied: slot.occupied,
          capacity: slot.capacity,
          blockedSeats: slot.blockedSeats,
          status: slotStatus({ ...slot, expiredHeld: 0 }),
        }
      : null;
  return {
    zones: zoneRows.map((zone) => {
      const own = slots.filter((s) => s.zoneId === zone.id);
      const current = own.find((s) => s.startsAt <= now && s.endsAt > now);
      const next = own.find((s) => s.startsAt > now);
      return {
        id: zone.id,
        name: zone.name,
        color: zone.color as ZoneColor,
        current: view(current),
        next: view(next),
      };
    }),
  };
}

export const SEARCH_PAGE_SIZE = 20;

/**
 * Buscar reservas por código, o por nombre, documento o teléfono del responsable. Las próximas primero
 * (de la más cercana a la más lejana) y después las pasadas (de la más reciente a la más vieja).
 */
export async function searchBookings(
  db: DbExecutor,
  params: { locationIds: readonly string[] | null; q: string; page: number; now?: Date },
) {
  const now = params.now ?? nowUtc();
  const q = params.q.trim();
  const code = q.toUpperCase().replace(/\s+/g, "");
  let condition;
  if (isBookingCode(code)) condition = eq(bookings.code, code);
  else if (q.length >= 2) {
    const found = await searchCustomers(db, q, 50);
    if (found.length === 0) return { items: [], page: 1, pageCount: 1 };
    condition = inArray(
      bookings.customerId,
      found.map((c) => c.id),
    );
  } else return { items: [], page: 1, pageCount: 1 };
  const where = and(
    condition,
    params.locationIds ? inArray(bookings.locationId, [...params.locationIds]) : undefined,
  );
  const [{ total }] = await db
    .select({ total: sql<number>`count(*)` })
    .from(bookings)
    .where(where);
  const pageCount = Math.max(1, Math.ceil(Number(total) / SEARCH_PAGE_SIZE));
  const page = Math.min(Math.max(1, params.page), pageCount);
  const rows = await db
    .select({ id: bookings.id })
    .from(bookings)
    .where(where)
    .orderBy(
      sql`case when ${bookings.startsAt} >= ${now} then 0 else 1 end`,
      sql`case when ${bookings.startsAt} >= ${now} then ${bookings.startsAt} end asc`,
      desc(bookings.startsAt),
    )
    .limit(SEARCH_PAGE_SIZE)
    .offset((page - 1) * SEARCH_PAGE_SIZE);
  const summaries = await summarizeBookings(
    db,
    rows.map((r) => r.id),
  );
  return {
    items: rows.map((r) => summaries.get(r.id)!).filter(Boolean),
    page,
    pageCount,
  };
}
