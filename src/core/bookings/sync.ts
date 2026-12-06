import { and, asc, eq, gte, inArray, isNull, lte } from "drizzle-orm";
import { businessDate, localTime, nowUtc } from "../dates";
import type { Database, DbExecutor } from "../db/client";
import {
  bookingItems,
  bookingSlotAllocations,
  businessHours,
  calendarExceptions,
  holidays,
  locations,
  slotBlocks,
  slotTemplates,
  timeSlots,
  zones,
} from "../db/schema";
import { withTransaction } from "../db/transaction";
import {
  normalizeTime,
  resolveOpeningHours,
  weekdayOf,
  type CalendarExceptionInput,
} from "../hours/rules";
import { newId } from "../ids";
import { enqueue } from "../jobs/enqueue";
import { addDays } from "../pricing/week-map";
import { getSetting } from "../settings/service";
import { blockedSeatsFor, planSlots, type BlockData, type PlannedSlot } from "./slots";
import { toTemplateData } from "./zone-service";

/**
 * Generación y regeneración de franjas (plan de la etapa 4, paso RS2; sección 4.2, A4 y A5).
 *
 * - Crea las franjas que faltan; actualiza capacidad y recambio de las que no tienen reservas.
 * - En las que tienen reservas, sube la capacidad o la deja si la nueva es menor que lo ocupado (y lo
 *   informa).
 * - Borra las sobrantes sin reservas y marca `outside_hours` las sobrantes con reservas.
 * - Recalcula los lugares bloqueados de lo que toca.
 * - **Nunca toca franjas que ya empezaron.**
 */

export interface SyncReport {
  created: number;
  updated: number;
  deleted: number;
  /** Franjas que quedaron fuera de horario con reservas. */
  outsideHours: number;
  /** Franjas cuya capacidad nueva es menor que lo ocupado: conservan la suya. */
  cannotLower: number;
  /** Identificadores de las franjas con reservas que quedaron fuera de horario (en esta corrida). */
  outsideHoursSlotIds: string[];
}

const slotKey = (zoneId: string, startsAt: Date) => `${zoneId}|${startsAt.getTime()}`;

/** Bloqueos activos de la sede que tocan el rango de fechas. */
export async function activeBlocks(
  db: DbExecutor,
  locationId: string,
  from: string,
  to: string,
): Promise<BlockData[]> {
  const rows = await db
    .select()
    .from(slotBlocks)
    .where(
      and(
        eq(slotBlocks.locationId, locationId),
        isNull(slotBlocks.archivedAt),
        lte(slotBlocks.dateFrom, to),
        gte(slotBlocks.dateTo, from),
      ),
    );
  return rows.map((row) => ({
    id: row.id,
    zoneId: row.zoneId,
    dateFrom: row.dateFrom,
    dateTo: row.dateTo,
    timeFrom: row.timeFrom ? row.timeFrom.slice(0, 5) : null,
    timeTo: row.timeTo ? row.timeTo.slice(0, 5) : null,
    seats: row.seats,
    reason: row.reason,
  }));
}

/** Las franjas de la sede en un rango, bloqueadas en el orden de la sección 4.3 (inicio, zona, id). */
async function lockedSlots(db: DbExecutor, locationId: string, from: string, to: string) {
  return db
    .select()
    .from(timeSlots)
    .where(
      and(
        eq(timeSlots.locationId, locationId),
        gte(timeSlots.businessDate, from),
        lte(timeSlots.businessDate, to),
      ),
    )
    .orderBy(asc(timeSlots.startsAt), asc(timeSlots.zoneId), asc(timeSlots.id))
    .for("update");
}

/** Lo que hace falta para planear las franjas de una sede en un rango. */
async function loadPlanInputs(db: DbExecutor, locationId: string, from: string, to: string) {
  const [location] = await db.select().from(locations).where(eq(locations.id, locationId)).limit(1);
  if (!location) return null;
  const active = location.isActive && location.archivedAt === null;
  const zoneRows = active
    ? await db
        .select()
        .from(zones)
        .where(and(eq(zones.locationId, locationId), isNull(zones.archivedAt)))
        .orderBy(asc(zones.position))
    : [];
  const zoneIds = zoneRows.map((z) => z.id);
  const [templateRows, hourRows, exceptionRows, holidayRows] = await Promise.all([
    zoneIds.length
      ? db
          .select()
          .from(slotTemplates)
          .where(and(inArray(slotTemplates.zoneId, zoneIds), isNull(slotTemplates.archivedAt)))
      : Promise.resolve([]),
    db.select().from(businessHours).where(eq(businessHours.locationId, locationId)),
    db
      .select()
      .from(calendarExceptions)
      .where(
        and(
          eq(calendarExceptions.locationId, locationId),
          gte(calendarExceptions.date, from),
          lte(calendarExceptions.date, to),
        ),
      ),
    db
      .select({ date: holidays.date, name: holidays.name })
      .from(holidays)
      .where(and(gte(holidays.date, from), lte(holidays.date, to))),
  ]);
  const templates = new Map<string, ReturnType<typeof toTemplateData>[]>();
  for (const row of templateRows) {
    const list = templates.get(row.zoneId) ?? [];
    list.push(toTemplateData(row));
    templates.set(row.zoneId, list);
  }
  return {
    timeZone: location.timezone,
    zones: zoneRows.map((z) => ({
      id: z.id,
      capacity: z.capacity,
      turnoverMinutes: z.turnoverMinutes,
    })),
    templates,
    hours: hourRows,
    exceptions: new Map(exceptionRows.map((row) => [row.date, row])),
    holidays: new Map(holidayRows.map((row) => [row.date, row.name])),
  };
}

/** Las franjas planeadas de un rango de fechas (inclusive). */
export async function planRange(
  db: DbExecutor,
  locationId: string,
  from: string,
  to: string,
): Promise<{ planned: PlannedSlot[]; timeZone: string } | null> {
  const inputs = await loadPlanInputs(db, locationId, from, to);
  if (!inputs) return null;
  const holidaySet = new Set(inputs.holidays.keys());
  const planned: PlannedSlot[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const weekday = weekdayOf(date);
    const exception = inputs.exceptions.get(date);
    const opening = resolveOpeningHours({
      date,
      regularRanges: inputs.hours
        .filter((row) => row.weekday === weekday)
        .map((row) => ({
          opensAt: normalizeTime(row.opensAt),
          closesAt: normalizeTime(row.closesAt),
        })),
      exception: exception
        ? {
            type: exception.type as CalendarExceptionInput["type"],
            opensAt: exception.opensAt,
            closesAt: exception.closesAt,
          }
        : null,
      holiday: inputs.holidays.has(date) ? { name: inputs.holidays.get(date) ?? "" } : null,
    });
    planned.push(
      ...planSlots({
        date,
        zones: inputs.zones,
        templates: inputs.templates,
        openingRanges: opening.ranges,
        holidays: holidaySet,
        timeZone: inputs.timeZone,
      }),
    );
  }
  return { planned, timeZone: inputs.timeZone };
}

/**
 * Sincroniza las franjas de una sede entre dos fechas de negocio (inclusive). Con `dryRun` no escribe
 * nada: devuelve lo que pasaría (lo usan los horarios para avisar de reservas que quedan afuera).
 */
export async function syncSlots(
  db: DbExecutor,
  params: { locationId: string; from: string; to: string; now?: Date; dryRun?: boolean },
): Promise<SyncReport> {
  const { locationId, from, to, dryRun = false } = params;
  const now = params.now ?? nowUtc();
  const report: SyncReport = {
    created: 0,
    updated: 0,
    deleted: 0,
    outsideHours: 0,
    cannotLower: 0,
    outsideHoursSlotIds: [],
  };
  const plan = await planRange(db, locationId, from, to);
  const existing = dryRun
    ? await db
        .select()
        .from(timeSlots)
        .where(
          and(
            eq(timeSlots.locationId, locationId),
            gte(timeSlots.businessDate, from),
            lte(timeSlots.businessDate, to),
          ),
        )
    : await lockedSlots(db, locationId, from, to);
  const future = existing.filter((slot) => slot.startsAt.getTime() > now.getTime());
  const byKey = new Map(future.map((slot) => [slotKey(slot.zoneId, slot.startsAt), slot]));
  const planned = (plan?.planned ?? []).filter((slot) => slot.startsAt.getTime() > now.getTime());
  const blocks = await activeBlocks(db, locationId, from, to);
  const seen = new Set<string>();
  const inserts: (typeof timeSlots.$inferInsert)[] = [];

  for (const slot of planned) {
    const key = slotKey(slot.zoneId, slot.startsAt);
    seen.add(key);
    const current = byKey.get(key);
    if (!current) {
      report.created++;
      inserts.push({
        id: newId(),
        locationId,
        zoneId: slot.zoneId,
        businessDate: slot.businessDate,
        startsAt: slot.startsAt,
        endsAt: slot.endsAt,
        turnoverMinutes: slot.turnoverMinutes,
        capacity: slot.capacity,
        blockedSeats: blockedSeatsFor(slot, blocks),
      });
      continue;
    }
    let capacity = slot.capacity;
    let turnover = slot.turnoverMinutes;
    if (current.occupied > 0) {
      if (capacity < current.occupied) {
        capacity = current.capacity;
        if (slot.capacity !== current.capacity) report.cannotLower++;
      }
      // Con reservas, el recambio no cambia: el cliente ya sabe a qué hora termina.
      turnover = current.turnoverMinutes;
    }
    const blocked = blockedSeatsFor({ ...slot, capacity }, blocks);
    if (
      capacity !== current.capacity ||
      turnover !== current.turnoverMinutes ||
      blocked !== current.blockedSeats ||
      current.outsideHours
    ) {
      report.updated++;
      if (!dryRun)
        await db
          .update(timeSlots)
          .set({
            capacity,
            turnoverMinutes: turnover,
            blockedSeats: blocked,
            outsideHours: false,
          })
          .where(eq(timeSlots.id, current.id));
    }
  }

  const toDelete: string[] = [];
  for (const slot of future) {
    if (seen.has(slotKey(slot.zoneId, slot.startsAt))) continue;
    if (slot.occupied > 0) {
      report.outsideHoursSlotIds.push(slot.id);
      if (!slot.outsideHours) {
        report.outsideHours++;
        if (!dryRun)
          await db.update(timeSlots).set({ outsideHours: true }).where(eq(timeSlots.id, slot.id));
      }
    } else {
      report.deleted++;
      toDelete.push(slot.id);
    }
  }
  if (!dryRun) {
    for (let i = 0; i < toDelete.length; i += 500)
      await db.delete(timeSlots).where(inArray(timeSlots.id, toDelete.slice(i, i + 500)));
    for (let i = 0; i < inserts.length; i += 500)
      await db.insert(timeSlots).values(inserts.slice(i, i + 500));
  }
  return report;
}

/**
 * Recalcula los lugares bloqueados de las franjas que no empezaron de una sede en un rango, en la misma
 * transacción que guarda o levanta un bloqueo. Devuelve cuántas franjas quedan con más reservas que
 * lugares.
 */
export async function recomputeBlockedSeats(
  db: DbExecutor,
  params: { locationId: string; from: string; to: string; now?: Date },
): Promise<{ overbooked: number; overbookedSlotIds: string[] }> {
  const now = params.now ?? nowUtc();
  const [location] = await db
    .select({ timezone: locations.timezone })
    .from(locations)
    .where(eq(locations.id, params.locationId))
    .limit(1);
  const timeZone = location?.timezone ?? "UTC";
  const slots = (await lockedSlots(db, params.locationId, params.from, params.to)).filter(
    (slot) => slot.startsAt.getTime() > now.getTime(),
  );
  const blocks = await activeBlocks(db, params.locationId, params.from, params.to);
  const overbookedSlotIds: string[] = [];
  for (const slot of slots) {
    const blocked = blockedSeatsFor(
      {
        zoneId: slot.zoneId,
        businessDate: slot.businessDate,
        time: localTime(slot.startsAt, timeZone),
        capacity: slot.capacity,
      },
      blocks,
    );
    if (blocked !== slot.blockedSeats)
      await db.update(timeSlots).set({ blockedSeats: blocked }).where(eq(timeSlots.id, slot.id));
    if (slot.occupied > slot.capacity - blocked) overbookedSlotIds.push(slot.id);
  }
  return { overbooked: overbookedSlotIds.length, overbookedSlotIds };
}

// ── Encolar la regeneración (A4) ────────────────────────────────────────────

/** Sedes activas y no archivadas. */
async function activeLocationIds(db: DbExecutor): Promise<string[]> {
  const rows = await db
    .select({ id: locations.id })
    .from(locations)
    .where(and(eq(locations.isActive, true), isNull(locations.archivedAt)));
  return rows.map((row) => row.id);
}

/**
 * Encola `slots.sync` en la **misma transacción** que el cambio que la origina (horarios, excepciones,
 * feriados, zonas, reglas de aforo, horizonte). Sin sede: todas las activas. El rango se calcula al
 * correr la tarea (hoy a hoy + horizonte).
 */
export async function enqueueSlotSync(db: DbExecutor, locationId?: string | null): Promise<void> {
  const ids = locationId ? [locationId] : await activeLocationIds(db);
  for (const id of ids) await enqueue(db, "slots.sync", { locationId: id });
}

/** Hoy y hoy + horizonte, en la zona horaria de la sede. */
export async function syncRange(
  db: DbExecutor,
  locationId: string,
  now: Date = nowUtc(),
): Promise<{ from: string; to: string }> {
  const [location] = await db
    .select({ timezone: locations.timezone })
    .from(locations)
    .where(eq(locations.id, locationId))
    .limit(1);
  const today = businessDate(now, location?.timezone ?? "UTC");
  const { horizonDays } = await getSetting("business.bookings");
  return { from: today, to: addDays(today, horizonDays) };
}

/** La tarea: sincroniza una sede en su propia transacción (todo o nada). */
export async function runSlotSync(
  db: Database,
  locationId: string,
  options: { now?: Date; from?: string; to?: string } = {},
): Promise<SyncReport> {
  const range =
    options.from && options.to
      ? { from: options.from, to: options.to }
      : await syncRange(db, locationId, options.now);
  return withTransaction((tx) => syncSlots(tx, { locationId, ...range, now: options.now }), { db });
}

/** La tarea diaria: completa el horizonte de cada sede activa. */
export async function runDailySlotSync(db: Database, now: Date = nowUtc()): Promise<void> {
  for (const id of await activeLocationIds(db)) await runSlotSync(db, id, { now });
}

/** Cuántas reservas distintas ocupan estas franjas (por sus asignaciones). */
export async function countBookingsInSlots(
  db: DbExecutor,
  slotIds: readonly string[],
): Promise<number> {
  if (slotIds.length === 0) return 0;
  const rows = await db
    .selectDistinct({ id: bookingItems.bookingId })
    .from(bookingSlotAllocations)
    .innerJoin(bookingItems, eq(bookingItems.id, bookingSlotAllocations.bookingItemId))
    .where(inArray(bookingSlotAllocations.timeSlotId, [...slotIds]));
  return rows.length;
}

/**
 * El aviso de los horarios (RS2): después de guardar un horario o un día especial, en la misma
 * transacción, cuántas reservas quedarían en franjas fuera de horario. `null` si ninguna.
 */
export async function outsideHoursWarning(
  db: DbExecutor,
  locationId: string,
  range?: { from: string; to: string },
): Promise<string | null> {
  const { from, to } = range ?? (await syncRange(db, locationId));
  const report = await syncSlots(db, { locationId, from, to, dryRun: true });
  const bookings = await countBookingsInSlots(db, report.outsideHoursSlotIds);
  if (bookings === 0) return null;
  return bookings === 1
    ? "Hay 1 reserva en franjas que quedan fuera de horario."
    : `Hay ${bookings} reservas en franjas que quedan fuera de horario.`;
}
