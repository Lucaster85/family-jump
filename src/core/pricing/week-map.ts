import { minutesOf, weekdayOf } from "../hours/rules";
import { applicableRules, priceAtLocal, type PriceContext, type PriceSource } from "./price";

/**
 * Mapa de precios de la semana (R10): para una semana, una sede y una modalidad, los tramos de cada día
 * con su precio y de dónde sale. Cada tramo cambia donde cambia el precio (o la regla que lo da).
 * Función pura.
 */

export interface WeekMapSegment {
  /** Minutos desde las 00:00 (el fin puede ser 1440 = 24:00). */
  from: number;
  to: number;
  price: string;
  source: PriceSource;
  ruleId: string | null;
  ruleName: string | null;
}

export interface WeekMapDay {
  date: string;
  /** 1 = lunes … 7 = domingo. */
  weekday: number;
  holidayName: string | null;
  segments: WeekMapSegment[];
}

export const DEFAULT_MAP_HOURS = { start: 8 * 60, end: 24 * 60 } as const;

/** El lunes de la semana de una fecha "AAAA-MM-DD". */
export function weekStartOf(date: string): string {
  return addDays(date, 1 - weekdayOf(date));
}

export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  return utc.toISOString().slice(0, 10);
}

/**
 * Horas del mapa: del menor horario de apertura al mayor cierre de las sedes activas; sin horarios
 * cargados, de 08:00 a 24:00.
 */
export function mapHours(ranges: readonly { opensAt: string; closesAt: string }[]): {
  start: number;
  end: number;
} {
  if (ranges.length === 0) return { ...DEFAULT_MAP_HOURS };
  return {
    start: Math.min(...ranges.map((range) => minutesOf(range.opensAt))),
    end: Math.max(...ranges.map((range) => minutesOf(range.closesAt))),
  };
}

export function buildWeekMap(
  input: PriceContext & {
    /** Cualquier fecha de la semana: el mapa va de lunes a domingo. */
    date: string;
    /** Fecha → nombre del feriado. */
    holidays: ReadonlyMap<string, string>;
    hours?: { start: number; end: number };
  },
): WeekMapDay[] {
  const { start, end } = input.hours ?? DEFAULT_MAP_HOURS;
  const rules = applicableRules(input);
  const cuts = new Set<number>([start, end]);
  for (const rule of rules) {
    if (!rule.timeFrom || !rule.timeTo) continue;
    for (const minute of [minutesOf(rule.timeFrom), minutesOf(rule.timeTo)])
      if (minute > start && minute < end) cuts.add(minute);
  }
  const points = [...cuts].sort((a, b) => a - b);
  const monday = weekStartOf(input.date);

  return Array.from({ length: 7 }, (_, index) => {
    const date = addDays(monday, index);
    const holidayName = input.holidays.get(date) ?? null;
    const segments: WeekMapSegment[] = [];
    for (let i = 0; i < points.length - 1; i++) {
      const price = priceAtLocal(
        input,
        { date, minute: points[i], isHoliday: holidayName !== null },
        rules,
      );
      const last = segments[segments.length - 1];
      if (last && last.price === price.price && last.ruleId === price.ruleId)
        last.to = points[i + 1];
      else segments.push({ from: points[i], to: points[i + 1], ...price });
    }
    return { date, weekday: index + 1, holidayName, segments };
  });
}
