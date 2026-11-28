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
