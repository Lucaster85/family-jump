import { and, asc, desc, eq, gte, isNotNull, isNull, lte } from "drizzle-orm";
import { localTime, nowUtc } from "../dates";
import type { DbExecutor } from "../db/client";
import { locations, slotBlocks, timeSlots, zones } from "../db/schema";
import { newId } from "../ids";
import { addDays, weekStartOf } from "../pricing/week-map";
import { describeBlockEffect, overbookedWarning, type SlotBlockInput } from "./blocks";
import { slotStatus } from "./availability";
import { jumpRangeText } from "./slots";
import { recomputeBlockedSeats } from "./sync";
import { BookingError } from "./zones";

/**
 * Bloqueos de franjas en la base (plan de la etapa 4, paso RS2, A6). Guardar o levantar un bloqueo
 * recalcula `blocked_seats` de las franjas que toca **en la misma transacción**.
 */

async function checkPlace(db: DbExecutor, input: SlotBlockInput) {
  const [location] = await db
    .select({ id: locations.id })
    .from(locations)
    .where(
      and(
        eq(locations.id, input.locationId),
        eq(locations.isActive, true),
        isNull(locations.archivedAt),
      ),
    )
    .limit(1);
  if (!location) throw new BookingError("location_not_found", "La sede elegida no está activa.");
  if (input.zoneId) {
    const [zone] = await db
      .select({ id: zones.id })
      .from(zones)
      .where(
        and(
          eq(zones.id, input.zoneId),
          eq(zones.locationId, input.locationId),
          isNull(zones.archivedAt),
        ),
      )
      .limit(1);
    if (!zone) throw new BookingError("zone_not_found", "Esa zona no es de esta sede.");
  }
}

function blockColumns(input: SlotBlockInput) {
  return {
    zoneId: input.zoneId,
    dateFrom: input.dateFrom,
    dateTo: input.dateTo,
    timeFrom: input.timeFrom,
    timeTo: input.timeTo,
    seats: input.seats,
    reason: input.reason,
  };
}

/**
 * Crea (o edita) un bloqueo y recalcula las franjas. Un bloqueo que deja franjas con más reservas que
 * lugares se guarda igual y devuelve el aviso.
 */
export async function saveSlotBlock(
  db: DbExecutor,
  input: SlotBlockInput,
  blockId?: string,
): Promise<{ id: string; warning: string | null; before: unknown }> {
  await checkPlace(db, input);
  let before: typeof slotBlocks.$inferSelect | null = null;
  if (blockId) {
    const [row] = await db
      .select()
      .from(slotBlocks)
      .where(and(eq(slotBlocks.id, blockId), isNull(slotBlocks.archivedAt)))
      .limit(1)
      .for("update");
    if (!row || row.locationId !== input.locationId)
      throw new BookingError("block_not_found", "Ese bloqueo ya no está activo.");
    before = row;
    await db.update(slotBlocks).set(blockColumns(input)).where(eq(slotBlocks.id, blockId));
  }
  const id = blockId ?? newId();
  if (!blockId)
    await db
      .insert(slotBlocks)
      .values({ id, locationId: input.locationId, ...blockColumns(input) });
  const from = before && before.dateFrom < input.dateFrom ? before.dateFrom : input.dateFrom;
  const to = before && before.dateTo > input.dateTo ? before.dateTo : input.dateTo;
  const { overbooked } = await recomputeBlockedSeats(db, {
    locationId: input.locationId,
    from,
    to,
  });
  return { id, warning: overbookedWarning(overbooked), before };
}

/** Levanta (archiva) un bloqueo y devuelve los lugares a las franjas. */
export async function liftSlotBlock(db: DbExecutor, blockId: string) {
  const [row] = await db
    .select()
    .from(slotBlocks)
    .where(and(eq(slotBlocks.id, blockId), isNull(slotBlocks.archivedAt)))
    .limit(1)
    .for("update");
  if (!row) throw new BookingError("block_not_found", "Ese bloqueo ya no está activo.");
  await db.update(slotBlocks).set({ archivedAt: nowUtc() }).where(eq(slotBlocks.id, blockId));
  await recomputeBlockedSeats(db, {
    locationId: row.locationId,
    from: row.dateFrom,
    to: row.dateTo,
  });
  return row;
}

/** Bloqueos de una sede: activos (que no terminaron) o levantados. */
export async function listSlotBlocks(
  db: DbExecutor,
  locationId: string,
  state: "active" | "lifted",
  today: string,
) {
  const rows = await db
    .select({
      id: slotBlocks.id,
      zoneId: slotBlocks.zoneId,
      zoneName: zones.name,
      dateFrom: slotBlocks.dateFrom,
      dateTo: slotBlocks.dateTo,
      timeFrom: slotBlocks.timeFrom,
      timeTo: slotBlocks.timeTo,
      seats: slotBlocks.seats,
      reason: slotBlocks.reason,
      archivedAt: slotBlocks.archivedAt,
    })
    .from(slotBlocks)
    .leftJoin(zones, eq(zones.id, slotBlocks.zoneId))
    .where(
      and(
        eq(slotBlocks.locationId, locationId),
        state === "active"
          ? and(isNull(slotBlocks.archivedAt), gte(slotBlocks.dateTo, today))
          : isNotNull(slotBlocks.archivedAt),
      ),
    )
    .orderBy(state === "active" ? asc(slotBlocks.dateFrom) : desc(slotBlocks.archivedAt))
    .limit(200);
  return rows.map((row) => ({
    ...row,
    timeFrom: row.timeFrom ? row.timeFrom.slice(0, 5) : null,
    timeTo: row.timeTo ? row.timeTo.slice(0, 5) : null,
    effect: describeBlockEffect(row.seats),
    lifted: row.archivedAt !== null,
  }));
}

/**
 * Las franjas de una semana de una zona con su capacidad (pantalla de zonas, RS2; `HeatGrid` la
 * reemplaza en RS5). Por día, cada hora con su capacidad, lo bloqueado y si quedó fuera de horario.
 */
export async function getSlotsPreview(db: DbExecutor, zoneId: string, date: string) {
  const [zone] = await db
    .select({ id: zones.id, locationId: zones.locationId, timezone: locations.timezone })
    .from(zones)
    .innerJoin(locations, eq(locations.id, zones.locationId))
    .where(eq(zones.id, zoneId))
    .limit(1);
  if (!zone) throw new BookingError("zone_not_found", "Esa zona ya no existe.");
  const monday = weekStartOf(date);
  const sunday = addDays(monday, 6);
  const rows = await db
    .select()
    .from(timeSlots)
    .where(
      and(
        eq(timeSlots.zoneId, zoneId),
        gte(timeSlots.businessDate, monday),
        lte(timeSlots.businessDate, sunday),
      ),
    )
    .orderBy(asc(timeSlots.startsAt));
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).map((day) => ({
    date: day,
    slots: rows
      .filter((row) => row.businessDate === day)
      .map((row) => {
        const time = localTime(row.startsAt, zone.timezone);
        return {
          id: row.id,
          time,
          range: jumpRangeText(time, row.turnoverMinutes),
          capacity: row.capacity,
          blockedSeats: row.blockedSeats,
          occupied: row.occupied,
          outsideHours: row.outsideHours,
          status: slotStatus({ ...row, expiredHeld: 0 }),
        };
      }),
  }));
  return { weekStart: monday, days };
}
