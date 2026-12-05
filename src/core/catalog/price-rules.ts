import { z } from "zod";
import { describeWindow, useWindowSchema, type UseWindow } from "../pricing/window";
import { NAME_MAX } from "./categories";
import { priceSchema } from "./products";

/**
 * Reglas de precio (plan de la etapa 3, paso CA4): validación y resumen. Puras.
 */

export const MAX_PRICE_RULES = 30;

const id = z.string().length(26);

export const priceRuleInputSchema = z.intersection(
  z.object({
    name: z
      .string()
      .trim()
      .min(1, "Falta el nombre")
      .max(NAME_MAX, `El nombre tiene hasta ${NAME_MAX} caracteres`),
    /** Vacía: todas las sedes (R2). */
    locationId: id.nullable().default(null),
    /** Vacía: todas las modalidades. */
    productVariantId: id.nullable().default(null),
    price: priceSchema,
  }),
  useWindowSchema,
);
export type PriceRuleInput = z.infer<typeof priceRuleInputSchema>;

/**
 * Resumen legible de una regla, para el historial y la lista: "Sábados y feriados · Sala cerrada · de 10
 * a 14 · desde el 01/01/2027"; con más de una sede activa suma la sede ("· Sede Centro" o "· Todas las
 * sedes").
 */
export function describeRule(
  rule: UseWindow,
  options: {
    variantName?: string | null;
    locationName?: string | null;
    showLocation?: boolean;
  } = {},
): string {
  const text = describeWindow(rule, [options.variantName]);
  if (!options.showLocation) return text;
  return `${text} · ${options.locationName ?? "Todas las sedes"}`;
}
