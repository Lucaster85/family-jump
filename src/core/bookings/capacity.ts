import { and, asc, eq, gt, inArray, lt, notInArray, or, sql } from "drizzle-orm";
import { audit } from "../audit/audit";
import { localTime } from "../dates";
import type { DbExecutor, Transaction } from "../db/client";
import {
  bookingItems,
  bookings,
  bookingSlotAllocations,
  locations,
  timeSlots,
  zones,
} from "../db/schema";
import { newId } from "../ids";
import { reportError } from "../observability/sentry";
import { freeSeats, HOUR_MS, isSellable } from "./availability";
import { BookingError } from "./zones";

/**
 * El aforo se toca en **un solo lugar** (plan de la etapa 4, sección 4.3 y regla 6 de la sección 1): solo
 * este archivo escribe `time_slots.occupied` y `booking_slot_allocations` (una prueba estructural lo
 * verifica).
 *
 * Reservar: (1) `SELECT … FOR UPDATE` de **todas** las franjas que hacen falta, ordenadas por inicio, zona e
 * identificador (dos reservas que se cruzan nunca se traban: piden en el mismo orden); (2) vence las
 * retenidas vencidas que ocupan esas franjas; (3) verifica el lugar libre; (4) suma lo ocupado y guarda
 * las asignaciones.
 */

/** Estados que ya no ocupan aforo. */
export const RELEASED_STATUSES = ["cancelled", "expired"] as const;

export interface SlotRequest {
  bookingItemId: string;
  zoneId: string;
  startsAt: Date;
  slotCount: number;
  persons: number;
}

type SlotRow = typeof timeSlots.$inferSelect;
const key = (zoneId: string, at: number) => `${zoneId}|${at}`;

/** Bloquea franjas por identificador en el orden de la sección 4.3. */
async function lockSlotsById(db: DbExecutor, ids: readonly string[]): Promise<SlotRow[]> {
  if (ids.length === 0) return [];
  return db
    .select()
    .from(timeSlots)
    .where(inArray(timeSlots.id, [...ids]))
    .orderBy(asc(timeSlots.startsAt), asc(timeSlots.zoneId), asc(timeSlots.id))
    .for("update");
}

/** Retenidas vencidas (`pending_payment` con `held_until` pasado) que ocupan alguna de esas franjas. */
async function expiredHoldsOn(db: DbExecutor, slotIds: readonly string[], now: Date) {
  if (slotIds.length === 0) return [];
  const rows = await db
    .selectDistinct({ bookingId: bookings.id })
    .from(bookingSlotAllocations)
    .innerJoin(bookingItems, eq(bookingItems.id, bookingSlotAllocations.bookingItemId))
    .innerJoin(bookings, eq(bookings.id, bookingItems.bookingId))
    .where(
      and(
        inArray(bookingSlotAllocations.timeSlotId, [...slotIds]),
        eq(bookings.status, "pending_payment"),
        lt(bookings.heldUntil, now),
      ),
    );
  return rows.map((row) => row.bookingId);
}

/** Las franjas que ocupan unas reservas. */
async function slotIdsOfBookings(db: DbExecutor, bookingIds: readonly string[]) {
  if (bookingIds.length === 0) return [];
  const rows = await db
    .selectDistinct({ slotId: bookingSlotAllocations.timeSlotId })
    .from(bookingSlotAllocations)
    .innerJoin(bookingItems, eq(bookingItems.id, bookingSlotAllocations.bookingItemId))
    .where(inArray(bookingItems.bookingId, [...bookingIds]));
  return rows.map((row) => row.slotId);
}

/**
 * Quita lo que ocupan unas reservas (sus franjas ya tienen que estar bloqueadas, o se bloquean acá en
 * orden): resta `occupied` y borra sus asignaciones.
 */
async function releaseLocked(db: DbExecutor, bookingIds: readonly string[]) {
  if (bookingIds.length === 0) return;
  const allocations = await db
    .select({
      id: bookingSlotAllocations.id,
      slotId: bookingSlotAllocations.timeSlotId,
      persons: bookingSlotAllocations.persons,
    })
    .from(bookingSlotAllocations)
    .innerJoin(bookingItems, eq(bookingItems.id, bookingSlotAllocations.bookingItemId))
    .where(inArray(bookingItems.bookingId, [...bookingIds]));
  const bySlot = new Map<string, number>();
  for (const a of allocations) bySlot.set(a.slotId, (bySlot.get(a.slotId) ?? 0) + a.persons);
  for (const [slotId, persons] of bySlot)
    await db
      .update(timeSlots)
      .set({ occupied: sql`GREATEST(${timeSlots.occupied} - ${persons}, 0)` })
      .where(eq(timeSlots.id, slotId));
  if (allocations.length)
    await db.delete(bookingSlotAllocations).where(
      inArray(
        bookingSlotAllocations.id,
        allocations.map((a) => a.id),
      ),
    );
}

/** Hook para que el pago (RS8) venza el intento de una retención que vence. */
type OnHoldExpired = (db: DbExecutor, bookingIds: readonly string[], now: Date) => Promise<void>;
const holdExpiredHooks: OnHoldExpired[] = [];
export function onHoldExpired(hook: OnHoldExpired) {
  if (!holdExpiredHooks.includes(hook)) holdExpiredHooks.push(hook);
}

/**
 * Vence reservas retenidas: libera sus franjas y pasan a `expired`. No tienen venta (la venta web nace al
 * aprobarse el pago), así que no hay nada que acreditar.
 */
export async function expireHeldBookings(
  db: DbExecutor,
  bookingIds: readonly string[],
  now: Date,
): Promise<number> {
  if (bookingIds.length === 0) return 0;
  const current = await db
    .select({ id: bookings.id })
    .from(bookings)
    .where(
      and(
        inArray(bookings.id, [...bookingIds]),
        eq(bookings.status, "pending_payment"),
        lt(bookings.heldUntil, now),
      ),
    )
    .for("update");
  const ids = current.map((row) => row.id);
  if (ids.length === 0) return 0;
  await lockSlotsById(db, await slotIdsOfBookings(db, ids));
  await releaseLocked(db, ids);
  await db
    .update(bookings)
    .set({ status: "expired", expiredAt: now })
    .where(inArray(bookings.id, ids));
  for (const hook of holdExpiredHooks) await hook(db, ids, now);
  return ids.length;
}

export interface ReserveOptions {
  now: Date;
  /** Minutos después de empezar que se sigue vendiendo la franja en este canal. */
  currentSlotMinutes: number;
  /** Última fecha de negocio vendible. */
  lastDate: string;
  /** Para reprogramar: las franjas de estas reservas se bloquean junto con las nuevas (en orden) y se liberan. */
  releaseBookingIds?: readonly string[];
}

/** "15:00" en la zona de la sede. */
async function timeZoneOf(db: DbExecutor, locationId: string) {
  const [row] = await db
    .select({ timezone: locations.timezone })
    .from(locations)
    .where(eq(locations.id, locationId))
    .limit(1);
  return row?.timezone ?? "America/Argentina/Buenos_Aires";
}

/**
 * Reserva las franjas de los ítems de una reserva. Falla (y no cambia nada) si alguna franja no existe,
 * quedó fuera de horario, ya no se vende o no tiene lugar: "Ya no quedan lugares a las 15:00 en Área
 * principal: quedan 3".
 */
export async function reserveSlots(
  db: DbExecutor,
  locationId: string,
  requests: readonly SlotRequest[],
  options: ReserveOptions,
): Promise<void> {
  const { now } = options;
  const needed = new Map<string, { zoneId: string; at: number }>();
  for (const request of requests)
    for (let i = 0; i < request.slotCount; i++) {
      const at = request.startsAt.getTime() + i * HOUR_MS;
      needed.set(key(request.zoneId, at), { zoneId: request.zoneId, at });
    }
  const zoneIds = [...new Set(requests.map((r) => r.zoneId))];
  const starts = [...new Set([...needed.values()].map((n) => n.at))].map((at) => new Date(at));
  const candidates = zoneIds.length
    ? await db
        .select({ id: timeSlots.id, zoneId: timeSlots.zoneId, startsAt: timeSlots.startsAt })
        .from(timeSlots)
        .where(and(inArray(timeSlots.zoneId, zoneIds), inArray(timeSlots.startsAt, starts)))
    : [];
  const neededIds = candidates
    .filter((c) => needed.has(key(c.zoneId, c.startsAt.getTime())))
    .map((c) => c.id);

  // Lo que se libera en la misma transacción: retenidas vencidas y, al reprogramar, la reserva vieja.
  const expired = await expiredHoldsOn(db, neededIds, now);
  const releasing = [...(options.releaseBookingIds ?? [])];
  const extra = await slotIdsOfBookings(db, [...expired, ...releasing]);
  const locked = await lockSlotsById(db, [...new Set([...neededIds, ...extra])]);
  if (expired.length) await expireHeldBookings(db, expired, now);
  if (releasing.length) await releaseLocked(db, releasing);

  // Se vuelven a leer las franjas (ya bloqueadas) con lo que quedó después de liberar. Tiene que ser una
  // lectura con bloqueo: una lectura común ve la foto del comienzo de la transacción (REPEATABLE READ),
  // no lo que otra reserva confirmó mientras esta esperaba el bloqueo.
  const fresh = await lockSlotsById(
    db,
    locked.map((s) => s.id),
  );
  const byKey = new Map(fresh.map((slot) => [key(slot.zoneId, slot.startsAt.getTime()), slot]));
  const timeZone = await timeZoneOf(db, locationId);
  const zoneNames = new Map(
    (zoneIds.length
      ? await db
          .select({ id: zones.id, name: zones.name })
          .from(zones)
          .where(inArray(zones.id, zoneIds))
      : []
    ).map((z) => [z.id, z.name]),
  );
  const describe = (zoneId: string, at: number) =>
    `a las ${localTime(new Date(at), timeZone)} en ${zoneNames.get(zoneId) ?? "la zona"}`;

  const demand = new Map<string, number>();
  for (const request of requests) {
    let date: string | null = null;
    for (let i = 0; i < request.slotCount; i++) {
      const at = request.startsAt.getTime() + i * HOUR_MS;
      const slot = byKey.get(key(request.zoneId, at));
      if (!slot || (date !== null && slot.businessDate !== date))
        throw new BookingError("slot_missing", `No hay turno ${describe(request.zoneId, at)}.`);
      date ??= slot.businessDate;
      if (slot.outsideHours)
        throw new BookingError(
          "slot_outside_hours",
          `El turno ${describe(request.zoneId, at)} quedó fuera de horario.`,
        );
      if (i === 0 && !isSellable(slot.startsAt, now, options.currentSlotMinutes))
        throw new BookingError(
          "slot_started",
          `El turno ${describe(request.zoneId, at)} ya empezó.`,
        );
      if (slot.businessDate > options.lastDate)
        throw new BookingError("beyond_horizon", "Esa fecha todavía no se puede reservar.");
      demand.set(slot.id, (demand.get(slot.id) ?? 0) + request.persons);
    }
  }
  for (const [slotId, persons] of demand) {
    const slot = fresh.find((s) => s.id === slotId)!;
    const free = freeSeats({ ...slot, expiredHeld: 0 });
    if (free < persons)
      throw new BookingError(
        "no_room",
        `Ya no quedan lugares ${describe(slot.zoneId, slot.startsAt.getTime())}: ${
          free === 0 ? "está completo" : `quedan ${free}`
        }.`,
      );
  }
  for (const [slotId, persons] of demand)
    await db
      .update(timeSlots)
      .set({ occupied: sql`${timeSlots.occupied} + ${persons}` })
      .where(eq(timeSlots.id, slotId));
  for (const request of requests)
    for (let i = 0; i < request.slotCount; i++) {
      const slot = byKey.get(key(request.zoneId, request.startsAt.getTime() + i * HOUR_MS))!;
      await db.insert(bookingSlotAllocations).values({
        id: newId(),
        bookingItemId: request.bookingItemId,
        timeSlotId: slot.id,
        persons: request.persons,
      });
    }
}

/** Libera lo que ocupan unas reservas (cancelar). Bloquea sus franjas en el orden de 4.3. */
export async function releaseSlots(db: DbExecutor, bookingIds: readonly string[]): Promise<void> {
  await lockSlotsById(db, await slotIdsOfBookings(db, bookingIds));
  await releaseLocked(db, bookingIds);
}

/**
 * Control diario (sección 4.3): compara `occupied` con la suma de asignaciones de las reservas que ocupan
 * aforo; si difieren, lo registra (registro de errores y `audit_log`) y corrige el contador.
 */
export async function checkOccupancy(
  tx: Transaction,
): Promise<{ corrected: { slotId: string; before: number; after: number }[] }> {
  const sums = await tx
    .select({
      slotId: bookingSlotAllocations.timeSlotId,
      total: sql<string>`SUM(${bookingSlotAllocations.persons})`,
    })
    .from(bookingSlotAllocations)
    .innerJoin(bookingItems, eq(bookingItems.id, bookingSlotAllocations.bookingItemId))
    .innerJoin(bookings, eq(bookings.id, bookingItems.bookingId))
    .where(notInArray(bookings.status, [...RELEASED_STATUSES]))
    .groupBy(bookingSlotAllocations.timeSlotId);
  const expected = new Map(sums.map((row) => [row.slotId, Number(row.total)]));
  const candidates = await tx
    .select({ id: timeSlots.id, occupied: timeSlots.occupied })
    .from(timeSlots)
    .where(
      expected.size
        ? or(gt(timeSlots.occupied, 0), inArray(timeSlots.id, [...expected.keys()]))
        : gt(timeSlots.occupied, 0),
    );
  const wrong = candidates.filter((slot) => slot.occupied !== (expected.get(slot.id) ?? 0));
  const corrected: { slotId: string; before: number; after: number }[] = [];
  if (wrong.length === 0) return { corrected };
  for (const slot of await lockSlotsById(
    tx,
    wrong.map((w) => w.id),
  )) {
    // Con la franja bloqueada, se vuelve a sumar con una lectura con bloqueo (una reserva que se confirmó
    // mientras tanto ya está incluida; una lectura común vería la foto vieja).
    const rows = await tx
      .select({ persons: bookingSlotAllocations.persons })
      .from(bookingSlotAllocations)
      .innerJoin(bookingItems, eq(bookingItems.id, bookingSlotAllocations.bookingItemId))
      .innerJoin(bookings, eq(bookings.id, bookingItems.bookingId))
      .where(
        and(
          eq(bookingSlotAllocations.timeSlotId, slot.id),
          notInArray(bookings.status, [...RELEASED_STATUSES]),
        ),
      )
      .for("update");
    const after = rows.reduce((sum, row) => sum + row.persons, 0);
    if (slot.occupied === after) continue;
    await tx.update(timeSlots).set({ occupied: after }).where(eq(timeSlots.id, slot.id));
    corrected.push({ slotId: slot.id, before: slot.occupied, after });
  }
  if (corrected.length) {
    console.error(`Aforo desfasado en ${corrected.length} franjas: se corrigió el contador.`);
    reportError(new Error(`Aforo desfasado en ${corrected.length} franjas`), {
      jobType: "bookings.check_occupancy",
    });
    await audit(tx, {
      actor: { type: "system" },
      action: "time_slots.occupancy_corrected",
      entityType: "time_slot",
      after: corrected,
    });
  }
  return { corrected };
}
