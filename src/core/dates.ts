/**
 * Fechas. Todo se guarda y se calcula en UTC; la zona horaria de una sede se aplica
 * solo para mostrar y para decidir a qué "fecha de negocio" pertenece un instante.
 *
 * Se usa `Intl` (incluido en Node, sin librería de fechas).
 */

export class DateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DateError";
  }
}

/** Zona horaria por defecto de las sedes (Argentina). */
export const DEFAULT_TIME_ZONE = "America/Argentina/Buenos_Aires";

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

/** Instante actual (UTC). Centralizado para poder fijarlo en las pruebas. */
export function nowUtc(): Date {
  return new Date();
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    try {
      formatter = new Intl.DateTimeFormat("en-US", {
        timeZone,
        hourCycle: "h23",
        year: "numeric",
        month: "numeric",
        day: "numeric",
        hour: "numeric",
        minute: "numeric",
        second: "numeric",
      });
    } catch {
      throw new DateError(`Zona horaria inválida: "${timeZone}"`);
    }
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

function assertValid(instant: Date): void {
  if (Number.isNaN(instant.getTime())) throw new DateError("Fecha inválida");
}

/** Fecha y hora de un instante tal como se ven en la zona horaria dada. */
export function toZonedParts(instant: Date, timeZone: string): ZonedParts {
  assertValid(instant);
  const values: Record<string, number> = {};
  for (const part of formatterFor(timeZone).formatToParts(instant)) {
    if (part.type !== "literal") values[part.type] = Number(part.value);
  }
  return {
    year: values.year,
    month: values.month,
    day: values.day,
    hour: values.hour,
    minute: values.minute,
    second: values.second,
  };
}

const pad = (value: number, length = 2) => String(value).padStart(length, "0");

/**
 * Fecha de negocio ("AAAA-MM-DD") de un instante: el día calendario en la zona de la sede.
 * Una venta de las 22:00 de Buenos Aires (01:00 UTC del día siguiente) cae en el día de Buenos Aires.
 */
export function businessDate(instant: Date, timeZone: string): string {
  const { year, month, day } = toZonedParts(instant, timeZone);
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
}

/** Hora local ("HH:MM") de un instante en la zona de la sede. */
export function localTime(instant: Date, timeZone: string): string {
  const { hour, minute } = toZonedParts(instant, timeZone);
  return `${pad(hour)}:${pad(minute)}`;
}

const LOCAL_INPUT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/** Fecha y hora local en el formato de `<input type="datetime-local">` ("AAAA-MM-DDTHH:mm"). */
export function toLocalInput(instant: Date, timeZone: string): string {
  const { year, month, day, hour, minute } = toZonedParts(instant, timeZone);
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}`;
}

/**
 * Pasa una fecha y hora local ("AAAA-MM-DDTHH:mm", como las ve la persona en la zona del negocio) al
 * instante UTC que se guarda. Si la hora no existe o es ambigua por el cambio de hora, se usa la
 * más cercana que la zona acepta. Falla con una hora inválida.
 */
export function fromLocalInput(local: string, timeZone: string): Date {
  const match = LOCAL_INPUT.exec(local);
  if (!match) throw new DateError(`Fecha y hora inválidas: "${local}"`);
  const [year, month, day, hour, minute] = match.slice(1).map(Number);
  const wanted = Date.UTC(year, month - 1, day, hour, minute);
  const check = new Date(wanted);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day ||
    hour > 23 ||
    minute > 59
  ) {
    throw new DateError(`Fecha y hora inválidas: "${local}"`);
  }
  // La diferencia entre lo que muestra la zona y lo que se pidió es el corrimiento (offset); se ajusta dos veces
  // por si el corrimiento cambia entre la estimación y el resultado (cambio de hora).
  let guess = wanted;
  for (let i = 0; i < 2; i++) {
    const shown = toZonedParts(new Date(guess), timeZone);
    const shownAsUtc = Date.UTC(shown.year, shown.month - 1, shown.day, shown.hour, shown.minute);
    guess += wanted - shownAsUtc;
  }
  return new Date(guess);
}

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Años cumplidos a una fecha ("AAAA-MM-DD"), por ejemplo la fecha de negocio de hoy. Un chico
 * nacido el 2019-12-02 tiene 6 años el 2026-12-01 y 7 el 2026-12-02. Un nacido el 29 de febrero
 * cumple el 1 de marzo en los años que no son bisiestos.
 */
export function ageOn(birthDate: string, date: string): number {
  const birth = DATE_ONLY.exec(birthDate);
  const on = DATE_ONLY.exec(date);
  if (!birth || !on) throw new DateError(`Fecha inválida: "${birth ? date : birthDate}"`);
  const [by, bm, bd] = birth.slice(1).map(Number);
  const [y, m, d] = on.slice(1).map(Number);
  let age = y - by;
  if (m < bm || (m === bm && d < bd)) age -= 1;
  return Math.max(0, age);
}

/** ¿Es una fecha real "AAAA-MM-DD"? (rechaza el 31 de abril o el 29 de febrero de un año común). */
export function isValidDateOnly(value: string): boolean {
  const match = DATE_ONLY.exec(value);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

/** "01/12/2026 15:30": fecha y hora cortas, en la zona del negocio. */
export function formatDateTime(instant: Date, timeZone: string): string {
  const p = toZonedParts(instant, timeZone);
  return `${pad(p.day)}/${pad(p.month)}/${pad(p.year, 4)} ${pad(p.hour)}:${pad(p.minute)}`;
}
