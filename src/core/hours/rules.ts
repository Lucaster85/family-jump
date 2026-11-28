/**
 * Reglas de horarios (P13). Puras: no tocan la base. `getOpeningHours` (en `index.ts`) las combina
 * con los datos.
 *
 * - Si la fecha tiene una excepción, **manda la excepción**: `closed` es cerrado; `special_hours`
 *   abre con el horario cargado.
 * - Si no tiene excepción, vale el horario habitual de ese día de la semana, **sea o no feriado**.
 * - Un día sin tramos está cerrado.
 * - `isHoliday` sale del registro de feriados y no cambia el horario por sí solo.
 */
export interface TimeRange {
  /** "HH:MM" */
  opensAt: string;
  closesAt: string;
}

export interface CalendarExceptionInput {
  type: "closed" | "special_hours";
  opensAt: string | null;
  closesAt: string | null;
  description?: string | null;
}

export type OpeningSource = "regular" | "exception";

export interface OpeningHours {
  date: string;
  open: boolean;
  ranges: TimeRange[];
  isHoliday: boolean;
  holidayName: string | null;
  /** De dónde sale el horario: el habitual o una excepción de ese día. */
  source: OpeningSource;
  exceptionType: CalendarExceptionInput["type"] | null;
  description: string | null;
}

export class HoursError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HoursError";
  }
}

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/;

/** Acepta "HH:MM" o "HH:MM:SS" (lo que devuelve la base) y devuelve "HH:MM". */
export function normalizeTime(value: string): string {
  const match = TIME_PATTERN.exec(value.trim());
  if (!match) throw new HoursError(`Hora inválida: "${value}"`);
  return `${match[1]}:${match[2]}`;
}

export function minutesOf(time: string): number {
  const [hours, minutes] = normalizeTime(time).split(":").map(Number);
  return hours * 60 + minutes;
}

/** Día de la semana de una fecha "AAAA-MM-DD": 1 = lunes … 7 = domingo. */
export function weekdayOf(date: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HoursError(`Fecha inválida: "${date}"`);
  const [year, month, day] = date.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    throw new HoursError(`Fecha inválida: "${date}"`);
  }
  const jsDay = utc.getUTCDay(); // 0 = domingo
  return jsDay === 0 ? 7 : jsDay;
}

/** El cierre tiene que ser posterior a la apertura. */
export function validateRange(range: TimeRange): void {
  if (minutesOf(range.closesAt) <= minutesOf(range.opensAt)) {
    throw new HoursError("El cierre tiene que ser posterior a la apertura.");
  }
}

/** Valida los tramos de un día: cada uno bien formado y sin pisarse. Devuelve los tramos ordenados. */
export function validateRanges(ranges: TimeRange[]): TimeRange[] {
  const normalized = ranges.map((range) => ({
    opensAt: normalizeTime(range.opensAt),
    closesAt: normalizeTime(range.closesAt),
  }));
  normalized.forEach(validateRange);
  const sorted = [...normalized].sort((a, b) => minutesOf(a.opensAt) - minutesOf(b.opensAt));
  for (let index = 1; index < sorted.length; index++) {
    if (minutesOf(sorted[index].opensAt) < minutesOf(sorted[index - 1].closesAt)) {
      throw new HoursError("Los tramos de un mismo día no se pueden pisar.");
    }
  }
  return sorted;
}

/** Valida una excepción: el horario especial es obligatorio y el cierre va después de la apertura. */
export function validateException(exception: CalendarExceptionInput): TimeRange | null {
  if (exception.type === "closed") return null;
  if (!exception.opensAt || !exception.closesAt) {
    throw new HoursError(
      "Un día con horario especial necesita la hora de apertura y la de cierre.",
    );
  }
  const range = {
    opensAt: normalizeTime(exception.opensAt),
    closesAt: normalizeTime(exception.closesAt),
  };
  validateRange(range);
  return range;
}

export function resolveOpeningHours(params: {
  date: string;
  /** Tramos habituales del día de la semana de `date` (vacío = cerrado). */
  regularRanges: TimeRange[];
  exception?: CalendarExceptionInput | null;
  holiday?: { name: string } | null;
}): OpeningHours {
  const { date, exception, holiday } = params;
  const base = {
    date,
    isHoliday: Boolean(holiday),
    holidayName: holiday?.name ?? null,
  };

  if (exception) {
    const range = validateException(exception);
    return {
      ...base,
      open: exception.type === "special_hours",
      ranges: range ? [range] : [],
      source: "exception",
      exceptionType: exception.type,
      description: exception.description ?? null,
    };
  }

  const ranges = validateRanges(params.regularRanges);
  return {
    ...base,
    open: ranges.length > 0,
    ranges,
    source: "regular",
    exceptionType: null,
    description: null,
  };
}
