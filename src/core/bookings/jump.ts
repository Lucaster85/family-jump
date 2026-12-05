import { z } from "zod";

/**
 * Configuración de salto de un producto (plan de la etapa 4, paso RS1): validación pura.
 */

export const MAX_SLOT_COUNT = 4;
export const MAX_PERSONS_PER_UNIT = 20;
export const MAX_ARRIVAL_MINUTES = 60;
export const MAX_AGE = 99;
/** Lo que propone un salto nuevo mientras no hay configuración (`business.bookings.defaultArrivalMinutes`). */
export const DEFAULT_ARRIVAL_MINUTES = 15;

const int = (label: string, min: number, max: number) =>
  z.coerce
    .number({ error: `${label}: tiene que ser un número` })
    .int(`${label}: tiene que ser un número entero`)
    .min(min, `${label}: de ${min} a ${max}`)
    .max(max, `${label}: de ${min} a ${max}`);

const optionalAge = z.preprocess(
  (value) => (value === "" || value === undefined ? null : value),
  int("La edad", 0, MAX_AGE).nullable(),
);

export const jumpConfigInputSchema = z
  .object({
    zoneId: z.string().length(26, "Elegí la zona"),
    slotCount: int("Horas", 1, MAX_SLOT_COUNT).default(1),
    personsPerUnit: int("Personas por unidad", 1, MAX_PERSONS_PER_UNIT).default(1),
    requiresConsent: z.boolean().default(true),
    arrivalMinutes: int("Llegar antes", 0, MAX_ARRIVAL_MINUTES),
    minAge: optionalAge.default(null),
    maxAge: optionalAge.default(null),
  })
  .superRefine((value, ctx) => {
    if (value.minAge !== null && value.maxAge !== null && value.minAge > value.maxAge)
      ctx.addIssue({
        code: "custom",
        path: ["maxAge"],
        message: "La edad «hasta» no puede ser menor que «desde».",
      });
  });
export type JumpConfigInput = z.infer<typeof jumpConfigInputSchema>;

/** "Solo para chicos de 2 a 6 años", "desde 3 años", "hasta 12 años" o `null`. */
export function describeAges(config: { minAge: number | null; maxAge: number | null }) {
  const { minAge, maxAge } = config;
  if (minAge !== null && maxAge !== null) return `De ${minAge} a ${maxAge} años`;
  if (minAge !== null) return `Desde ${minAge} años`;
  if (maxAge !== null) return `Hasta ${maxAge} años`;
  return null;
}

/** "1 hora", "2 horas". */
export function describeHours(slotCount: number): string {
  return slotCount === 1 ? "1 hora" : `${slotCount} horas`;
}
