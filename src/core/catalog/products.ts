import { z } from "zod";
import { compareMoney, toDbMoney } from "../money";
import type { ModuleKey } from "../modules/modules";
import { richTextSchema } from "../web/richtext";
import { isNameTaken, NAME_MAX } from "./categories";

/**
 * Productos y variantes (plan de la etapa 3, paso CA2): reglas puras, sin base de datos.
 */

// ── Tipos ───────────────────────────────────────────────────────────────────

/**
 * Tipos que se ofrecen en esta etapa (punto 2 de 2.3). La entrega 2 suma `recipe` y el bloque G
 * `gift_card`: no aparecen como opción hasta entonces.
 */
export const PRODUCT_TYPES = ["resale", "combo", "timed_service", "event_package"] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number];

export function isProductType(value: string): value is ProductType {
  return (PRODUCT_TYPES as readonly string[]).includes(value);
}

/** Tipos atados a un rubro (R1): solo existen con su módulo prendido. */
export const PRODUCT_TYPE_MODULE: Partial<Record<ProductType, ModuleKey>> = {
  timed_service: "bookings",
  event_package: "events",
};

export const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  resale: "Producto",
  combo: "Combo",
  timed_service: "Salto",
  event_package: "Paquete de evento",
};

/** La línea de cada tipo en "Nuevo producto". */
export const PRODUCT_TYPE_HINTS: Record<ProductType, string> = {
  resale: "Medias, gaseosas, cualquier cosa que se vende tal cual",
  combo: "Varias cosas juntas a un precio",
  timed_service: "Una entrada por tiempo",
  event_package: "Un cumpleaños o un evento por persona",
};

/** Tipos que se pueden usar con los módulos prendidos. */
export async function availableProductTypes(
  isModuleEnabled: (key: ModuleKey) => Promise<boolean>,
): Promise<ProductType[]> {
  const types: ProductType[] = [];
  for (const type of PRODUCT_TYPES) {
    const requiredModule = PRODUCT_TYPE_MODULE[type];
    if (!requiredModule || (await isModuleEnabled(requiredModule))) types.push(type);
  }
  return types;
}

/** Variantes: en todos menos el combo, que se arma con sus grupos (CA3). */
export function allowsVariants(type: ProductType): boolean {
  return type !== "combo";
}

/** Cómo se llaman las variantes en la pantalla: "Modalidades" en un paquete, "Variantes" en el resto. */
export function variantsLabel(type: ProductType): { plural: string; singular: string } {
  return type === "event_package"
    ? { plural: "Modalidades", singular: "modalidad" }
    : { plural: "Variantes", singular: "variante" };
}

// ── IVA (R7) ────────────────────────────────────────────────────────────────

/** Alícuotas que se ofrecen (decidido: solo 21 % y 10,5 %). Si el contador pide otra, se suma acá. */
export const VAT_RATES = ["21", "10_5"] as const;
export type VatRate = (typeof VAT_RATES)[number];
export const DEFAULT_VAT_RATE: VatRate = "21";
export const VAT_RATE_LABELS: Record<VatRate, string> = { "21": "21 %", "10_5": "10,5 %" };

// ── Validaciones ────────────────────────────────────────────────────────────

export const MAX_VARIANTS = 20;
export const PRODUCT_NAME_MAX = 120;
export const SHORT_DESCRIPTION_MAX = 200;
export const DESCRIPTION_MAX = 4000;

/** Precio con IVA incluido: de 0 a 99.999.999,99, con dos decimales como máximo. Se guarda "1234.50". */
export const priceSchema = z
  .string()
  .trim()
  .regex(/^\d{1,8}(\.\d{1,2})?$/, "Ingresá un precio de 0 a 99.999.999,99, con hasta dos decimales")
  .transform((value) => toDbMoney(value));

/** Código interno opcional: hasta 40 letras, números, guiones o puntos. Vacío: sin código. */
export const skuSchema = z
  .string()
  .trim()
  .max(40, "El código tiene hasta 40 caracteres")
  .regex(/^[A-Za-z0-9.-]*$/, "El código solo lleva letras, números, guiones o puntos")
  .transform((value) => (value ? value : null));

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((value) => (value ? value : null));

/** Descripción: el texto enriquecido de la etapa 1 (sin links peligrosos), opcional. */
const descriptionSchema = z
  .string()
  .trim()
  .superRefine((value, ctx) => {
    if (!value) return;
    const result = richTextSchema(DESCRIPTION_MAX).safeParse(value);
    if (!result.success)
      for (const issue of result.error.issues)
        ctx.addIssue({ code: "custom", message: issue.message });
  })
  .transform((value) => (value ? value : null));

const id = z.string().length(26);

export const variantInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Falta el nombre")
    .max(NAME_MAX, `El nombre tiene hasta ${NAME_MAX} caracteres`),
  /** Vacío: usa el precio del producto. */
  price: z.union([z.literal("").transform(() => null), priceSchema]).prefault(""),
});
export type VariantInput = z.infer<typeof variantInputSchema>;

/** Todo lo del producto que se edita (el tipo se elige al crearlo y no cambia, R6). */
export const productDataSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Falta el nombre")
    .max(PRODUCT_NAME_MAX, `El nombre tiene hasta ${PRODUCT_NAME_MAX} caracteres`),
  categoryId: id,
  businessUnitId: id,
  basePrice: priceSchema,
  vatRate: z.enum(VAT_RATES).default(DEFAULT_VAT_RATE),
  sku: skuSchema.prefault(""),
  shortDescription: optionalText(
    SHORT_DESCRIPTION_MAX,
    `La descripción corta tiene hasta ${SHORT_DESCRIPTION_MAX} caracteres`,
  ).prefault(""),
  description: descriptionSchema.prefault(""),
  imageMediaId: id.nullable().default(null),
  sellWeb: z.boolean().default(false),
  sellPos: z.boolean().default(true),
});
export type ProductData = z.infer<typeof productDataSchema>;

export const newProductSchema = productDataSchema.extend({
  type: z.enum(PRODUCT_TYPES),
  variants: z.array(variantInputSchema).max(MAX_VARIANTS).default([]),
});
export type NewProduct = z.infer<typeof newProductSchema>;

export class ProductRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ProductRuleError";
  }
}

/**
 * Las variantes de un producto: solo en los tipos que las admiten, hasta 20 y con nombres que no se
 * repiten (sin distinguir mayúsculas ni acentos).
 */
export function checkVariants(
  type: ProductType,
  variants: readonly { id?: string; name: string }[],
): void {
  if (variants.length === 0) return;
  if (!allowsVariants(type))
    throw new ProductRuleError(
      "variants_not_allowed",
      "Un combo no lleva variantes: se arma con sus grupos.",
    );
  if (variants.length > MAX_VARIANTS)
    throw new ProductRuleError(
      "too_many_variants",
      `Un producto tiene hasta ${MAX_VARIANTS} ${variantsLabel(type).plural.toLowerCase()}.`,
    );
  variants.forEach((variant, index) => {
    const others = variants
      .slice(0, index)
      .map((other, at) => ({ id: other.id ?? `#${at}`, name: other.name }));
    if (isNameTaken(variant.name, others))
      throw new ProductRuleError(
        "duplicate_variant",
        `«${variant.name}» está repetida: cada ${variantsLabel(type).singular} tiene su propio nombre.`,
      );
  });
}

// ── Para mostrar ────────────────────────────────────────────────────────────

/**
 * Precio para la lista: el base o, si alguna variante activa tiene otro precio, el menor de todos
 * ("Desde"). Las reglas de precio (CA4) no cuentan acá.
 */
export function listPrice(
  basePrice: string,
  variants: readonly { price: string | null; isActive: boolean }[],
): { price: string; from: boolean } {
  const prices = [
    basePrice,
    ...variants.filter((v) => v.isActive && v.price !== null).map((v) => v.price!),
  ];
  const lowest = prices.reduce((min, price) => (compareMoney(price, min) < 0 ? price : min));
  const varies = prices.some((price) => compareMoney(price, basePrice) !== 0);
  return { price: toDbMoney(lowest), from: varies };
}
