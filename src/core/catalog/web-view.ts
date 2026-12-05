import { compareMoney, formatMoney, toDbMoney } from "../money";
import type { PriceRuleData } from "../pricing/price";
import { buildWeekMap } from "../pricing/week-map";
import { describeWindow, type UseWindow } from "../pricing/window";

/**
 * Lo que muestran los bloques "Precios y packs" y "Promociones" de la web (plan de la etapa 3, paso CA7).
 * Funciones puras. **Solo datos públicos:** nombre, descripción corta, imagen, precios, nombres de reglas
 * y de modalidades, etiqueta y resumen; nunca código interno, IVA, canales, orden ni identificadores.
 */

/** La imagen ya resuelta, como la usa la web (el mismo tipo que los demás medios). */
export interface PublicImage {
  fullUrl: string | null;
  altText: string;
  width: number | null;
  height: number | null;
  sources: { url: string; width: number }[];
}

export interface ProductCardView {
  name: string;
  shortDescription: string | null;
  image: PublicImage | null;
  /** "Desde $ 22.000" o "$ 22.000". */
  priceText: string | null;
  /** Modo detalle: una fila por regla, agrupadas por modalidad. */
  detail: { modality: string | null; rows: { label: string; price: string }[] }[] | null;
  /** "Otros días y horarios: $ 20.000", solo si el precio base aparece en el mapa de esta semana. */
  otherText: string | null;
}

export interface ProductsBlockView {
  kind: "products";
  cards: ProductCardView[];
}

export interface PromotionCardView {
  label: string;
  name: string;
  description: string | null;
  image: PublicImage | null;
  windowText: string;
}

export interface PromotionsBlockView {
  kind: "promotions";
  cards: PromotionCardView[];
}

export type CatalogBlockView = ProductsBlockView | PromotionsBlockView;

export interface WebProductData {
  name: string;
  shortDescription: string | null;
  basePrice: string;
  image: PublicImage | null;
  /** Variantes activas y no archivadas. */
  variants: { id: string; name: string; price: string | null }[];
  /** Reglas no archivadas, ya filtradas por la sede del bloque. */
  rules: PriceRuleData[];
}

/** Reglas que todavía valen: sin fecha "hasta" o con una que no pasó. */
export function currentRules(rules: readonly PriceRuleData[], today: string): PriceRuleData[] {
  return rules
    .filter((rule) => !rule.archived && (rule.dateTo === null || rule.dateTo >= today))
    .sort((a, b) => a.position - b.position);
}

/** "Desde $X": el menor entre el base, las variantes activas y las reglas que no terminaron. */
export function fromPrice(
  product: WebProductData,
  today: string,
): { amount: string; from: boolean } {
  const prices = [
    product.basePrice,
    ...product.variants.flatMap((v) => (v.price === null ? [] : [v.price])),
    ...currentRules(product.rules, today).map((rule) => rule.price),
  ];
  const lowest = prices.reduce((min, price) => (compareMoney(price, min) < 0 ? price : min));
  return {
    amount: toDbMoney(lowest),
    from: prices.some((price) => compareMoney(price, lowest) !== 0),
  };
}

/** Tarjeta de un producto en modo "Desde" o "Detalle". */
export function productCard(
  product: WebProductData,
  options: {
    mode: "from" | "detail";
    today: string;
    holidays: ReadonlyMap<string, string>;
    hours: { start: number; end: number };
  },
): ProductCardView {
  const base = {
    name: product.name,
    shortDescription: product.shortDescription,
    image: product.image,
  };
  if (options.mode === "from") {
    const { amount, from } = fromPrice(product, options.today);
    return {
      ...base,
      priceText: `${from ? "Desde " : ""}${formatMoney(amount)}`,
      detail: null,
      otherText: null,
    };
  }
  const rules = currentRules(product.rules, options.today);
  const groups: NonNullable<ProductCardView["detail"]> = [];
  for (const rule of rules) {
    const modality = rule.productVariantId
      ? (product.variants.find((v) => v.id === rule.productVariantId)?.name ?? null)
      : null;
    if (rule.productVariantId && modality === null) continue;
    let group = groups.find((g) => g.modality === modality);
    if (!group) groups.push((group = { modality, rows: [] }));
    group.rows.push({ label: rule.name, price: formatMoney(rule.price) });
  }
  // El precio base se nombra solo si de verdad se cobra en algún horario de esta semana.
  const map = buildWeekMap({
    product: { basePrice: product.basePrice },
    variant: null,
    locationId: "",
    rules: rules.map((rule) => ({ ...rule, locationId: null })),
    date: options.today,
    holidays: options.holidays,
    hours: options.hours,
  });
  const baseShows = map.some((day) => day.segments.some((segment) => segment.source === "base"));
  return {
    ...base,
    priceText: groups.length === 0 ? formatMoney(product.basePrice) : null,
    detail: groups.length > 0 ? groups : null,
    otherText:
      groups.length > 0 && baseShows
        ? `Otros días y horarios: ${formatMoney(product.basePrice)}`
        : null,
  };
}

export function promotionCard(promotion: {
  label: string;
  name: string;
  publicDescription: string | null;
  image: PublicImage | null;
  window: UseWindow;
}): PromotionCardView {
  return {
    label: promotion.label,
    name: promotion.name,
    description: promotion.publicDescription,
    image: promotion.image,
    windowText: describeWindow(promotion.window),
  };
}
