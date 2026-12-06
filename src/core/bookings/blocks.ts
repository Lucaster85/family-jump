import { z } from "zod";
import { isValidDateOnly } from "../dates";
import { minutesOf, normalizeTime } from "../hours/rules";
import { MAX_CAPACITY } from "./zones";

/**
 * Bloqueos de franjas (plan de la etapa 4, paso RS2, A6): validación pura.
 */

export const MAX_BLOCK_DAYS = 31;
export const BLOCK_REASON_MAX = 120;

const VALID_TIME = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
const optionalTime = z
  .string()
  .trim()
  .refine((value) => value === "" || VALID_TIME.test(value), "La hora no es válida")
  .transform((value) => (value ? normalizeTime(value) : null));
const requiredDate = z.string().refine(isValidDateOnly, "La fecha no es válida");

/** Días entre dos fechas "AAAA-MM-DD" (la segunda menos la primera). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export const slotBlockInputSchema = z
  .object({
    locationId: z.string().length(26),
    /** Vacía: todas las zonas de la sede. */
    zoneId: z.string().length(26).nullable().default(null),
    dateFrom: requiredDate,
    dateTo: requiredDate,
    timeFrom: optionalTime.prefault(""),
    timeTo: optionalTime.prefault(""),
    /** Vacío: cierre. */
    seats: z.preprocess(
      (value) => (value === "" || value === undefined ? null : value),
      z.coerce
        .number({ error: "Los lugares tienen que ser un número" })
        .int("Los lugares son un número entero")
        .min(1, `Los lugares van de 1 a ${MAX_CAPACITY.toLocaleString("es-AR")}`)
        .max(MAX_CAPACITY, `Los lugares van de 1 a ${MAX_CAPACITY.toLocaleString("es-AR")}`)
        .nullable(),
    ),
    reason: z
      .string()
      .trim()
      .min(1, "Falta el motivo")
      .max(BLOCK_REASON_MAX, `El motivo tiene hasta ${BLOCK_REASON_MAX} caracteres`),
  })
  .superRefine((value, ctx) => {
    if (value.dateFrom > value.dateTo)
      ctx.addIssue({
        code: "custom",
        path: ["dateTo"],
        message: "La fecha «hasta» no puede ser anterior a «desde».",
      });
    else if (daysBetween(value.dateFrom, value.dateTo) + 1 > MAX_BLOCK_DAYS)
      ctx.addIssue({
        code: "custom",
        path: ["dateTo"],
        message: `Un bloqueo abarca hasta ${MAX_BLOCK_DAYS} días.`,
      });
    if ((value.timeFrom === null) !== (value.timeTo === null))
      ctx.addIssue({
        code: "custom",
        path: ["timeTo"],
        message: "Poné las dos horas, o ninguna para todo el día.",
      });
    else if (value.timeFrom && value.timeTo && minutesOf(value.timeTo) <= minutesOf(value.timeFrom))
      ctx.addIssue({
        code: "custom",
        path: ["timeTo"],
        message: "La hora de fin tiene que ser posterior a la de inicio.",
      });
  });
export type SlotBlockInput = z.infer<typeof slotBlockInputSchema>;

/** "Cierre" o "−20 lugares". */
export function describeBlockEffect(seats: number | null): string {
  return seats === null
    ? "Cierre"
    : `−${seats.toLocaleString("es-AR")} ${seats === 1 ? "lugar" : "lugares"}`;
}

/** "3 franjas quedan con más reservas que lugares", o `null`. */
export function overbookedWarning(count: number): string | null {
  if (count === 0) return null;
  return count === 1
    ? "1 franja queda con más reservas que lugares."
    : `${count} franjas quedan con más reservas que lugares.`;
}
