import { and, asc, eq, gte, isNull } from "drizzle-orm";
import type { Database } from "@/core/db/client";
import { businessHours, calendarExceptions, holidays, locations } from "@/core/db/schema";
import { normalizeTime } from "@/core/hours";

export async function listLocations(db: Database) {
  return db
    .select()
    .from(locations)
    .where(isNull(locations.archivedAt))
    .orderBy(asc(locations.name));
}

export interface DaySchedule {
  weekday: number;
  ranges: { opensAt: string; closesAt: string }[];
}

/** La semana de una sede: siete días, cada uno con sus tramos (vacío = cerrado). */
export async function getWeekSchedule(db: Database, locationId: string): Promise<DaySchedule[]> {
  const rows = await db
    .select({
      weekday: businessHours.weekday,
      opensAt: businessHours.opensAt,
      closesAt: businessHours.closesAt,
    })
    .from(businessHours)
    .where(eq(businessHours.locationId, locationId))
    .orderBy(asc(businessHours.weekday), asc(businessHours.opensAt));
  return Array.from({ length: 7 }, (_, index) => ({
    weekday: index + 1,
    ranges: rows
      .filter((row) => row.weekday === index + 1)
      .map((row) => ({
        opensAt: normalizeTime(row.opensAt),
        closesAt: normalizeTime(row.closesAt),
      })),
  }));
}

export interface CalendarEntry {
  date: string;
  holidayId: string | null;
  holidayName: string | null;
  exception: {
    type: "closed" | "special_hours";
    opensAt: string | null;
    closesAt: string | null;
    description: string | null;
  } | null;
}

/**
 * Una sola lista por fecha que junta feriados y días con horario especial de una sede. Por defecto
 * muestra desde `from` en adelante.
 */
export async function listCalendarEntries(
  db: Database,
  locationId: string,
  options: { from?: string } = {},
): Promise<CalendarEntry[]> {
  const [holidayRows, exceptionRows] = await Promise.all([
    db
      .select()
      .from(holidays)
      .where(options.from ? gte(holidays.date, options.from) : undefined)
      .orderBy(asc(holidays.date)),
    db
      .select()
      .from(calendarExceptions)
      .where(
        and(
          eq(calendarExceptions.locationId, locationId),
          options.from ? gte(calendarExceptions.date, options.from) : undefined,
        ),
      )
      .orderBy(asc(calendarExceptions.date)),
  ]);
  const byDate = new Map<string, CalendarEntry>();
  const entry = (date: string) => {
    let found = byDate.get(date);
    if (!found) {
      found = { date, holidayId: null, holidayName: null, exception: null };
      byDate.set(date, found);
    }
    return found;
  };
  for (const row of holidayRows) {
    const e = entry(row.date);
    e.holidayId = row.id;
    e.holidayName = row.name;
  }
  for (const row of exceptionRows) {
    entry(row.date).exception = {
      type: row.type as "closed" | "special_hours",
      opensAt: row.opensAt ? normalizeTime(row.opensAt) : null,
      closesAt: row.closesAt ? normalizeTime(row.closesAt) : null,
      description: row.description,
    };
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}
