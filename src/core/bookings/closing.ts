import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { businessDate, fromLocalInput, isValidDateOnly, localTime, nowUtc } from "../dates";
import type { DbExecutor } from "../db/client";
import {
  bookingItems,
  bookings,
  calendarExceptions,
  customers,
  slotBlocks,
  zones,
} from "../db/schema";
import { newId } from "../ids";
import { enqueue } from "../jobs/enqueue";
import { HOUR_MS } from "./availability";
import { BLOCK_REASON_MAX, slotBlockInputSchema } from "./blocks";
import { saveSlotBlock } from "./block-service";
import { moneyOf, reprogramBooking } from "./changes";
import type { QuoteCartFn } from "./service";
import { blockedSeatsFor } from "./slots";
import { syncSlots } from "./sync";
import { locationTimeZone } from "./zone-service";
import { BookingError } from "./zones";

/**
 * Cerrar un día (o un tramo) que ya tiene reservas (plan de la etapa 4, paso RS12). El cierre de todo el
 * día en todas las zonas es un **día especial cerrado** (se ve en los horarios); un tramo o una zona es un
 * **bloqueo de cierre**. Las reservas afectadas se pasan a otro día o se cancelan, una por una.
 */

const VALID_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const scope = {
  locationId: z.string().length(26),
  date: z.string().refine(isValidDateOnly, "La fecha no es válida"),
  /** Vacías: todo el día. */
  timeFrom: z.string().regex(VALID_TIME, "La hora no es válida").nullable().default(null),
  timeTo: z.string().regex(VALID_TIME, "La hora no es válida").nullable().default(null),
  /** Vacía: todas las zonas. */
  zoneId: z.string().length(26).nullable().default(null),
};

function checkRange(
  value: { timeFrom: string | null; timeTo: string | null },
  ctx: z.RefinementCtx,
) {
  if ((value.timeFrom === null) !== (value.timeTo === null))
    ctx.addIssue({ code: "custom", path: ["timeTo"], message: "Faltan las dos horas." });
  else if (value.timeFrom && value.timeTo && value.timeFrom >= value.timeTo)
    ctx.addIssue({
      code: "custom",
      path: ["timeTo"],
      message: "La hora «hasta» tiene que ser posterior a «desde».",
    });
}

export const closureScopeSchema = z.object(scope).superRefine(checkRange);
export const closureSchema = z
  .object({
    ...scope,
    reason: z
      .string()
      .trim()
      .min(1, "Falta el motivo")
      .max(BLOCK_REASON_MAX, `El motivo tiene hasta ${BLOCK_REASON_MAX} caracteres`),
  })
  .superRefine(checkRange);

export type ClosureScope = z.infer<typeof closureScopeSchema>;
export type Closure = z.infer<typeof closureSchema>;

/** Las reservas vigentes (confirmadas o esperando el pago) que usan alguna hora de lo que se cierra. */
export async function affectedBookings(db: DbExecutor, closure: ClosureScope) {
  const timeZone = await locationTimeZone(db, closure.locationId);
  const rows = await db
    .select({ booking: bookings, item: bookingItems, zoneName: zones.name })
    .from(bookings)
    .innerJoin(bookingItems, eq(bookingItems.bookingId, bookings.id))
    .innerJoin(zones, eq(zones.id, bookingItems.zoneId))
    .where(
      and(
        eq(bookings.locationId, closure.locationId),
        eq(bookings.businessDate, closure.date),
        inArray(bookings.status, ["confirmed", "pending_payment"]),
        eq(bookingItems.status, "active"),
      ),
    )
    .orderBy(asc(bookings.startsAt), asc(bookings.code));
  const block = {
    id: "closure",
    zoneId: closure.zoneId,
    dateFrom: closure.date,
    dateTo: closure.date,
    timeFrom: closure.timeFrom,
    timeTo: closure.timeTo,
    seats: null,
  };
  const touched = rows.filter(({ item }) =>
    Array.from({ length: item.slotCount }, (_, i) => {
      const instant = new Date(item.startsAt.getTime() + i * HOUR_MS);
      return blockedSeatsFor(
        {
          zoneId: item.zoneId,
          businessDate: businessDate(instant, timeZone),
          time: localTime(instant, timeZone),
          capacity: 1,
        },
        [block],
      );
    }).some((blocked) => blocked > 0),
  );
  const ids = [...new Set(touched.map((row) => row.booking.id))];
  const names = new Map(
    (ids.length
      ? await db
          .select({ id: bookings.id, first: customers.firstName, last: customers.lastName })
          .from(bookings)
          .innerJoin(customers, eq(customers.id, bookings.customerId))
          .where(inArray(bookings.id, ids))
      : []
    ).map((row) => [row.id, `${row.first} ${row.last}`]),
  );
  return Promise.all(
    ids.map(async (id) => {
      const own = touched.filter((row) => row.booking.id === id);
      const { booking } = own[0];
      return {
        id,
        code: booking.code,
        status: booking.status,
        time: localTime(booking.startsAt, timeZone),
        persons: booking.persons,
        zones: [...new Set(own.map((row) => row.zoneName))].join(", "),
        customerName: names.get(id) ?? null,
        paid: (await moneyOf(db, id)).paid,
      };
    }),
  );
}

/** Cierra, **en la transacción de la acción**, y deja las franjas al día. Repetirlo no duplica nada. */
export async function closeForBookings(
  db: DbExecutor,
  closure: Closure,
  now: Date = nowUtc(),
): Promise<{ kind: "exception" | "block"; id: string }> {
  const timeZone = await locationTimeZone(db, closure.locationId);
  if (closure.date < businessDate(now, timeZone))
    throw new BookingError("date_past", "Esa fecha ya pasó.");

  if (!closure.timeFrom && !closure.zoneId) {
    const [before] = await db
      .select({ id: calendarExceptions.id })
      .from(calendarExceptions)
      .where(
        and(
          eq(calendarExceptions.locationId, closure.locationId),
          eq(calendarExceptions.date, closure.date),
        ),
      )
      .limit(1)
      .for("update");
    const values = {
      type: "closed" as const,
      opensAt: null,
      closesAt: null,
      description: closure.reason,
    };
    const id = before?.id ?? newId();
    if (before)
      await db.update(calendarExceptions).set(values).where(eq(calendarExceptions.id, id));
    else
      await db
        .insert(calendarExceptions)
        .values({ id, locationId: closure.locationId, date: closure.date, ...values });
    await syncSlots(db, {
      locationId: closure.locationId,
      from: closure.date,
      to: closure.date,
      now,
    });
    // Por si el rango de franjas todavía no llegaba a esa fecha.
    await enqueue(db, "slots.sync", {
      locationId: closure.locationId,
      from: closure.date,
      to: closure.date,
    });
    return { kind: "exception", id };
  }

  const input = slotBlockInputSchema.parse({
    locationId: closure.locationId,
    zoneId: closure.zoneId,
    dateFrom: closure.date,
    dateTo: closure.date,
    timeFrom: closure.timeFrom ?? "",
    timeTo: closure.timeTo ?? "",
    seats: null,
    reason: closure.reason,
  });
  const existing = await db
    .select()
    .from(slotBlocks)
    .where(
      and(
        eq(slotBlocks.locationId, closure.locationId),
        eq(slotBlocks.dateFrom, closure.date),
        eq(slotBlocks.dateTo, closure.date),
      ),
    );
  const same = existing.find(
    (block) =>
      !block.archivedAt &&
      block.seats === null &&
      block.zoneId === closure.zoneId &&
      (block.timeFrom?.slice(0, 5) ?? null) === closure.timeFrom &&
      (block.timeTo?.slice(0, 5) ?? null) === closure.timeTo,
  );
  if (same) return { kind: "block", id: same.id };
  const saved = await saveSlotBlock(db, input);
  return { kind: "block", id: saved.id };
}

/**
 * Pasa una reserva afectada a `date`, a la misma hora y en la misma zona (con las reglas de siempre de
 * reprogramar). `false` si ya estaba en ese día: repetir el pase no la mueve dos veces.
 */
export async function moveToDate(
  db: DbExecutor,
  booking: typeof bookings.$inferSelect,
  params: { date: string; quoteCart: QuoteCartFn; now?: Date },
): Promise<boolean> {
  if (booking.businessDate === params.date && booking.status === "confirmed") return false;
  const timeZone = await locationTimeZone(db, booking.locationId);
  const startsAt = fromLocalInput(
    `${params.date}T${localTime(booking.startsAt, timeZone)}`,
    timeZone,
  );
  await reprogramBooking(db, booking, {
    startsAt,
    by: "staff",
    quoteCart: params.quoteCart,
    now: params.now,
  });
  return true;
}
