import { and, eq } from "drizzle-orm";
import type { Database } from "../db/client";
import { businessHours, calendarExceptions, holidays } from "../db/schema";
import {
  normalizeTime,
  resolveOpeningHours,
  weekdayOf,
  type CalendarExceptionInput,
  type OpeningHours,
} from "./rules";

export * from "./rules";
export * from "./summary";
export { businessTimeZone } from "./time-zone";

/**
 * Horario de una sede en una fecha ("AAAA-MM-DD"): si abre, sus tramos y si es feriado.
 * La excepción de ese día manda; si no hay, vale el horario habitual, sea o no feriado.
 */
export async function getOpeningHours(
  db: Database,
  locationId: string,
  date: string,
): Promise<OpeningHours> {
  const weekday = weekdayOf(date);
  const [regular, [exception], [holiday]] = await Promise.all([
    db
      .select({ opensAt: businessHours.opensAt, closesAt: businessHours.closesAt })
      .from(businessHours)
      .where(and(eq(businessHours.locationId, locationId), eq(businessHours.weekday, weekday))),
    db
      .select()
      .from(calendarExceptions)
      .where(and(eq(calendarExceptions.locationId, locationId), eq(calendarExceptions.date, date)))
      .limit(1),
    db.select({ name: holidays.name }).from(holidays).where(eq(holidays.date, date)).limit(1),
  ]);

  return resolveOpeningHours({
    date,
    regularRanges: regular.map((row) => ({
      opensAt: normalizeTime(row.opensAt),
      closesAt: normalizeTime(row.closesAt),
    })),
    exception: exception
      ? ({
          type: exception.type as CalendarExceptionInput["type"],
          opensAt: exception.opensAt,
          closesAt: exception.closesAt,
          description: exception.description,
        } satisfies CalendarExceptionInput)
      : null,
    holiday: holiday ?? null,
  });
}
