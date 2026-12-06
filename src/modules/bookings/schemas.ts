import { z } from "zod";

/** Las líneas de una reserva que manda una pantalla (los precios los calcula el servidor). */
export const bookingLinesSchema = z
  .array(
    z.object({
      productId: z.string().length(26),
      variantId: z.string().length(26).nullable().optional(),
      quantity: z.number().int().min(1).max(500),
      selections: z.record(z.string(), z.array(z.string()).max(20)).optional(),
    }),
  )
  .min(1, "Elegí al menos un salto")
  .max(20);

/** Un instante en ISO ("2027-03-03T18:00:00.000Z"). */
export const instantSchema = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)), "La hora no es válida")
  .transform((value) => new Date(value));

export const PRICE_SOURCE_LABELS: Record<string, string> = {
  base: "Precio base",
  variant: "Precio de la variante",
  rule: "Regla",
};
