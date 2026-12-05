import Decimal from "decimal.js";
import { z } from "zod";
import { formatMoney, isZeroMoney } from "../money";
import type { QuantityBasis } from "../pricing/bundles";
import { NAME_MAX } from "./categories";
import { priceSchema, type ProductType } from "./products";

/**
 * Armado de combos y paquetes (plan de la etapa 3, paso CA3): reglas puras, sin base de datos.
 */

export const BUNDLE_TYPES = ["combo", "event_package"] as const satisfies readonly ProductType[];
export type BundleType = (typeof BUNDLE_TYPES)[number];

export function isBundleType(type: string): type is BundleType {
  return (BUNDLE_TYPES as readonly string[]).includes(type);
}

export const MAX_GROUPS = 12;
export const MAX_OPTIONS = 20;

export const QUANTITY_BASES = ["per_unit", "per_person", "per_event"] as const;
export const QUANTITY_BASIS_LABELS: Record<QuantityBasis, string> = {
  per_unit: "por unidad",
  per_person: "por persona",
  per_event: "por evento",
};

/** Qué puede ser opción (R13): en un combo, reventa y salto; en un paquete, además combos. */
export function optionProductTypes(bundle: BundleType): ProductType[] {
  return bundle === "combo" ? ["resale", "timed_service"] : ["resale", "timed_service", "combo"];
}

/** En un combo la cantidad es siempre por unidad; en un paquete, por persona o por evento. */
export function allowedBases(bundle: BundleType): QuantityBasis[] {
  return bundle === "combo" ? ["per_unit"] : ["per_person", "per_event"];
}

/** Cantidad de 0,001 a 9.999 con hasta tres decimales; se guarda "1.000". */
const QUANTITY = /^\d{1,4}(\.\d{1,3})?$/;
export const quantitySchema = z
  .string()
  .trim()
  .regex(QUANTITY, "Ingresá una cantidad de 0,001 a 9.999")
  // En Zod 4 el refine corre aunque falle el regex: se mira el formato antes de convertir.
  .refine(
    (value) => !QUANTITY.test(value) || new Decimal(value).greaterThan(0),
    "La cantidad tiene que ser mayor que 0",
  )
  .transform((value) => new Decimal(value).toFixed(3));

const choices = z.number().int().min(0).max(MAX_OPTIONS);

export const bundleGroupInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Falta el nombre")
    .max(NAME_MAX, `El nombre tiene hasta ${NAME_MAX} caracteres`),
  minChoices: choices,
  maxChoices: choices.min(1, "Se elige al menos una"),
});
export type BundleGroupInput = z.infer<typeof bundleGroupInputSchema>;

export const bundleOptionInputSchema = z.object({
  productId: z.string().length(26),
  productVariantId: z.string().length(26).nullable().default(null),
  quantity: quantitySchema,
  quantityBasis: z.enum(QUANTITY_BASES),
  /** Recargo de 0 a 99.999.999,99 (con IVA incluido). */
  surcharge: z.union([z.literal("").transform(() => "0.00"), priceSchema]).prefault(""),
  isDefault: z.boolean().default(false),
});
export type BundleOptionInput = z.infer<typeof bundleOptionInputSchema>;

export class BundleRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "BundleRuleError";
  }
}

/**
 * Mínimo y máximo de un grupo: `0 ≤ mínimo ≤ máximo ≤ opciones` y máximo de al menos 1; las opciones
 * por defecto no pasan del máximo.
 */
export function checkGroupChoices(options: {
  name: string;
  minChoices: number;
  maxChoices: number;
  optionCount: number;
  defaultCount: number;
}): void {
  const { name, minChoices, maxChoices, optionCount, defaultCount } = options;
  if (maxChoices < 1)
    throw new BundleRuleError("invalid_choices", `En «${name}» se elige al menos una opción.`);
  if (minChoices > maxChoices)
    throw new BundleRuleError(
      "invalid_choices",
      `En «${name}» el mínimo (${minChoices}) no puede ser mayor que el máximo (${maxChoices}).`,
    );
  if (maxChoices > optionCount)
    throw new BundleRuleError(
      "not_enough_options",
      `«${name}» tiene ${optionCount} ${optionCount === 1 ? "opción" : "opciones"}: no se pueden elegir ${maxChoices}.`,
    );
  if (defaultCount > maxChoices)
    throw new BundleRuleError(
      "too_many_defaults",
      `En «${name}» hay ${defaultCount} opciones por defecto y se eligen hasta ${maxChoices}.`,
    );
}

// ── Para mostrar ────────────────────────────────────────────────────────────

export interface GroupSummary {
  name: string;
  minChoices: number;
  maxChoices: number;
  options: {
    productName: string;
    quantity: string;
    quantityBasis: QuantityBasis;
    surcharge: string;
    isDefault: boolean;
  }[];
}

/** Un grupo de una sola opción con mínimo y máximo 1 se muestra como "Incluido". */
export function isIncludedGroup(
  group: Pick<GroupSummary, "minChoices" | "maxChoices" | "options">,
) {
  return group.options.length === 1 && group.minChoices === 1 && group.maxChoices === 1;
}

/** "1", "1,5", "0,25": la cantidad sin ceros de más. */
export function formatQuantity(value: string): string {
  return new Decimal(value).toString().replace(".", ",");
}

/** "Elegir de 1 a 2", "Elegir 1", "Hasta 2" o "Incluido". */
export function choicesLabel(group: Pick<GroupSummary, "minChoices" | "maxChoices" | "options">) {
  if (isIncludedGroup(group)) return "Incluido";
  if (group.minChoices === 0) return `Hasta ${group.maxChoices}`;
  if (group.minChoices === group.maxChoices) return `Elegir ${group.minChoices}`;
  return `Elegir de ${group.minChoices} a ${group.maxChoices}`;
}

/** Una opción en palabras: "1 Pizza por persona (+$ 1.500)". */
export function describeOption(option: GroupSummary["options"][number], bundle: BundleType) {
  const basis = bundle === "combo" ? "" : ` ${QUANTITY_BASIS_LABELS[option.quantityBasis]}`;
  const extra = isZeroMoney(option.surcharge) ? "" : ` (+${formatMoney(option.surcharge)})`;
  return `${formatQuantity(option.quantity)} ${option.productName}${basis}${extra}`;
}

/**
 * El contenido en una frase, para arriba de la pestaña: "Elegí 1 principal entre 3 · Incluye 1 Animador por
 * evento · Hasta 2 extras".
 */
export function describeBundle(groups: readonly GroupSummary[], bundle: BundleType): string {
  return groups
    .filter((group) => group.options.length > 0)
    .map((group) => {
      const name = group.name.toLowerCase();
      if (isIncludedGroup(group)) {
        const [option] = group.options;
        const basis = bundle === "combo" ? "" : ` ${QUANTITY_BASIS_LABELS[option.quantityBasis]}`;
        return `Incluye ${formatQuantity(option.quantity)} ${option.productName}${basis}`;
      }
      if (group.minChoices === 0) return `Hasta ${group.maxChoices} ${name}`;
      const among = `entre ${group.options.length}`;
      if (group.minChoices === group.maxChoices)
        return `Elegí ${group.minChoices} ${name} ${among}`;
      return `Elegí de ${group.minChoices} a ${group.maxChoices} ${name} ${among}`;
    })
    .join(" · ");
}
