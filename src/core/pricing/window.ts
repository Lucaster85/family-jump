import { z } from "zod";
import { isValidDateOnly } from "../dates";
import { minutesOf, normalizeTime, weekdayOf } from "../hours/rules";

/**
 * La "ventana de uso" (plan de la etapa 3, sección 4.1): qué días, en qué horario y entre qué fechas vale
 * una regla de precio o una promoción. La comparten las dos. Funciones puras.
 *
 * - **Días:** `weekdays` con los dígitos 1 = lunes … 7 = domingo, en orden y sin repetir (`"1234"`,
 *   `"67"`, `""`).
 * - **Feriado** (R9): `as_weekday` (como el día que cae), `include` (también todos los feriados; sin días,
 *   solo feriados) y `exclude` (nunca en feriados).
 * - **Horas:** el tramo es **[desde, hasta)**; las dos o ninguna (todo el día).
 * - **Fechas:** inclusivas.
 */

export const HOLIDAY_MODES = ["as_weekday", "include", "exclude"] as const;
export type HolidayMode = (typeof HOLIDAY_MODES)[number];

export const HOLIDAY_MODE_LABELS: Record<HolidayMode, string> = {
  as_weekday: "Como el día que cae",
  include: "También todos los feriados",
  exclude: "Nunca en feriados",
};

export interface UseWindow {
  weekdays: string;
  /** "HH:MM" o vacío. */
  timeFrom: string | null;
  timeTo: string | null;
  /** "AAAA-MM-DD" o vacío. */
  dateFrom: string | null;
  dateTo: string | null;
  holidayMode: HolidayMode;
}

/** ¿El día cuenta? Fechas, día de la semana y feriado. */
export function matchesDay(window: UseWindow, date: string, isHoliday: boolean): boolean {
  if (window.dateFrom && date < window.dateFrom) return false;
  if (window.dateTo && date > window.dateTo) return false;
  const inWeek = window.weekdays.includes(String(weekdayOf(date)));
  switch (window.holidayMode) {
    case "include":
      return isHoliday || inWeek;
    case "exclude":
      return !isHoliday && inWeek;
    default:
      return inWeek;
  }
}

/** ¿El minuto del día está en [desde, hasta)? Sin horas, todo el día. */
export function matchesTime(window: UseWindow, minute: number): boolean {
  if (!window.timeFrom || !window.timeTo) return true;
  return minute >= minutesOf(window.timeFrom) && minute < minutesOf(window.timeTo);
}

/** ¿Vale para esa fecha y esa hora del negocio? */
export function matchesWindow(
  window: UseWindow,
  at: { date: string; time: string; isHoliday: boolean },
): boolean {
  return matchesDay(window, at.date, at.isHoliday) && matchesTime(window, minutesOf(at.time));
}

// ── Validación ──────────────────────────────────────────────────────────────

const VALID_TIME = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

const optionalTime = z
  .string()
  .trim()
  .refine((value) => value === "" || VALID_TIME.test(value), {
    message: "La hora no es válida",
  })
  .transform((value) => (value ? normalizeTime(value) : null));

const optionalDate = z
  .string()
  .trim()
  .refine((value) => value === "" || isValidDateOnly(value), "La fecha no es válida")
  .transform((value) => (value ? value : null));

/** Ventana de uso que escribe una persona: la validan las reglas de precio y las promociones. */
export const useWindowSchema = z
  .object({
    weekdays: z.string().regex(/^1?2?3?4?5?6?7?$/, "Los días tienen que ir en orden y sin repetir"),
    timeFrom: optionalTime.prefault(""),
    timeTo: optionalTime.prefault(""),
    dateFrom: optionalDate.prefault(""),
    dateTo: optionalDate.prefault(""),
    holidayMode: z.enum(HOLIDAY_MODES).default("as_weekday"),
  })
  .superRefine((value, ctx) => {
    if (value.weekdays === "" && value.holidayMode !== "include")
      ctx.addIssue({
        code: "custom",
        path: ["weekdays"],
        message:
          "Elegí al menos un día (o «También todos los feriados» para que valga solo los feriados).",
      });
    if ((value.timeFrom === null) !== (value.timeTo === null))
      ctx.addIssue({
        code: "custom",
        path: ["timeTo"],
        message: "Poné las dos horas, o ninguna para todo el día.",
      });
    // En Zod 4 esto corre aunque un campo haya fallado: solo se comparan horas bien escritas.
    else if (
      value.timeFrom &&
      value.timeTo &&
      VALID_TIME.test(value.timeFrom) &&
      VALID_TIME.test(value.timeTo) &&
      minutesOf(value.timeTo) <= minutesOf(value.timeFrom)
    )
      ctx.addIssue({
        code: "custom",
        path: ["timeTo"],
        message: "La hora de fin tiene que ser posterior a la de inicio.",
      });
    if (value.dateFrom && value.dateTo && value.dateFrom > value.dateTo)
      ctx.addIssue({
        code: "custom",
        path: ["dateTo"],
        message: "La fecha «hasta» no puede ser anterior a «desde».",
      });
  });

// ── En palabras ─────────────────────────────────────────────────────────────

const DAY_PLURAL = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábados", "Domingos"];
const DAY_RANGE = ["Lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];

function joinList(items: string[]): string {
  return items.length <= 1
    ? (items[0] ?? "")
    : `${items.slice(0, -1).join(", ")} y ${items[items.length - 1]}`;
}

/** "Todos los días", "Lunes a jueves", "Sábados", "Sábados y domingos", "Lunes, miércoles y viernes". */
export function describeWeekdays(weekdays: string): string {
  const days = [...weekdays].map(Number).sort((a, b) => a - b);
  if (days.length === 7) return "Todos los días";
  if (days.length === 0) return "";
  const consecutive = days.every((day, i) => i === 0 || day === days[i - 1] + 1);
  if (consecutive && days.length >= 3)
    return `${DAY_RANGE[days[0] - 1]} a ${DAY_RANGE[days[days.length - 1] - 1]}`.replace(
      /^./,
      (c) => c.toUpperCase(),
    );
  const names = days.map((day, i) =>
    i === 0 ? DAY_PLURAL[day - 1] : DAY_PLURAL[day - 1].toLowerCase(),
  );
  return joinList(names);
}

function describeDays(window: UseWindow): string {
  const days = describeWeekdays(window.weekdays);
  if (window.holidayMode === "include") return days ? `${days} y feriados` : "Solo feriados";
  if (window.holidayMode === "exclude") return `${days}, no feriados`;
  return days;
}

/** "de 10 a 14", "de 10:30 a 14". */
export function describeTime(window: Pick<UseWindow, "timeFrom" | "timeTo">): string | null {
  if (!window.timeFrom || !window.timeTo) return null;
  const short = (time: string) => (time.endsWith(":00") ? String(Number(time.slice(0, 2))) : time);
  return `de ${short(window.timeFrom)} a ${short(window.timeTo)}`;
}

const dmy = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;

/** "del 01/12/2026 al 31/12/2026", "desde el 01/01/2027", "hasta el 31/12/2026". */
export function describeDates(window: Pick<UseWindow, "dateFrom" | "dateTo">): string | null {
  if (window.dateFrom && window.dateTo)
    return `del ${dmy(window.dateFrom)} al ${dmy(window.dateTo)}`;
  if (window.dateFrom) return `desde el ${dmy(window.dateFrom)}`;
  if (window.dateTo) return `hasta el ${dmy(window.dateTo)}`;
  return null;
}

/**
 * La ventana en palabras: "Lunes a viernes · de 10 a 15 · hasta el 31/12/2026". `extra` se intercala
 * después de los días (la modalidad de una regla de precio).
 */
export function describeWindow(
  window: UseWindow,
  extra: (string | null | undefined)[] = [],
): string {
  return [describeDays(window), ...extra, describeTime(window), describeDates(window)]
    .filter((part): part is string => Boolean(part))
    .join(" · ");
}
