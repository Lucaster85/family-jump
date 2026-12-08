import { addMoney, mulMoney, subMoney, sumMoney, toDbMoney } from "../money";
import {
  BundleError,
  resolveBundleSelection,
  type BundleComponent,
  type BundleGroupData,
} from "./bundles";
import { resolveUnitPrice, type PriceRuleData, type PriceSource } from "./price";
import {
  applyPromotions,
  MAX_LINE_QUANTITY,
  MAX_UNITS,
  PromotionEngineError,
  type LineDiscount,
  type PromotionData,
  type SaleChannel,
} from "./promotions";

/**
 * El cálculo completo de una compra (plan de la etapa 3, paso CA6). Función pura: por cada línea resuelve
 * el precio (4.2), los recargos del combo o paquete (4.4) y después las promociones (4.3). Los datos ya
 * vienen leídos: los lee `quoteCart` (`src/modules/catalog/pricing.ts`), **la única forma de calcular un
 * precio para cobrar**.
 */

export interface QuoteProduct {
  id: string;
  name: string;
  type: string;
  basePrice: string;
  sellWeb: boolean;
  sellPos: boolean;
  archived: boolean;
}

export interface QuoteVariant {
  id: string;
  productId: string;
  name: string;
  price: string | null;
  isActive: boolean;
  archived: boolean;
}

export interface QuoteLineInput {
  productId: string;
  variantId?: string | null;
  /** Unidades (en un paquete, las personas van en `persons`). */
  quantity?: number;
  /** Personas de un paquete de evento: el precio es por persona. */
  persons?: number;
  /** Lo elegido en cada grupo del combo o paquete. */
  selections?: Record<string, string[]>;
  /** Inicio del uso (la franja o el evento); sin uso con hora, cuenta la compra. */
  useAt?: Date | null;
}

export interface QuoteInput {
  lines: QuoteLineInput[];
  /**
   * Recalcular algo **ya vendido** (reprogramar o descontar una reserva, etapa 4): no se vuelve a exigir
   * que el producto o la variante sigan a la venta (se pudo pausar o archivar después).
   */
  alreadySold?: boolean;
  /** La sede de la venta (obligatoria). */
  locationId: string;
  purchasedAt: Date;
  channel: SaleChannel;
  products: ReadonlyMap<string, QuoteProduct>;
  variants: ReadonlyMap<string, QuoteVariant>;
  /** Grupos de cada combo o paquete. */
  groups: ReadonlyMap<string, BundleGroupData[]>;
  /** Reglas de cada producto. */
  rules: ReadonlyMap<string, PriceRuleData[]>;
  promotions: readonly PromotionData[];
  holidays: ReadonlySet<string>;
  timeZone: string;
}

export interface QuoteLine {
  productId: string;
  productName: string;
  variantId: string | null;
  variantName: string | null;
  quantity: number;
  /** Precio de lista por unidad, sin recargos, y de dónde sale. */
  price: string;
  priceSource: PriceSource;
  ruleName: string | null;
  /** Recargo por unidad (o por persona) de las opciones elegidas. */
  unitSurcharge: string;
  /** Recargo una vez por la línea (opciones por evento), sin promociones. */
  eventSurcharge: string;
  /** Lo que se cobra por unidad antes de promociones: precio + recargo por unidad. */
  unitPrice: string;
  components: BundleComponent[];
  discounts: LineDiscount[];
  /** Total de la línea: unidades, recargo por evento y descuentos. */
  total: string;
}

export interface QuoteResult {
  lines: QuoteLine[];
  listTotal: string;
  discountTotal: string;
  total: string;
}

export class QuoteError extends Error {
  constructor(
    readonly code: string,
    message: string,
    /** Línea con el problema (desde 0). */
    readonly line?: number,
  ) {
    super(message);
    this.name = "QuoteError";
  }
}

const isBundle = (type: string) => type === "combo" || type === "event_package";

export function quote(input: QuoteInput): QuoteResult {
  const prepared = input.lines.map((line, index) => {
    const fail = (code: string, message: string) => new QuoteError(code, message, index);
    const product = input.products.get(line.productId);
    if (!product) throw fail("product_not_found", "Ese producto no existe.");
    if (product.archived && !input.alreadySold)
      throw fail("product_archived", `«${product.name}» ya no se vende.`);
    if (!input.alreadySold && (input.channel === "web" ? !product.sellWeb : !product.sellPos))
      throw fail(
        "not_sold_on_channel",
        input.channel === "web"
          ? `«${product.name}»: no se vende por la web.`
          : `«${product.name}»: no se vende en el local.`,
      );

    const perPerson = product.type === "event_package";
    const quantity = perPerson ? (line.persons ?? 0) : (line.quantity ?? 1);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_LINE_QUANTITY)
      throw fail(
        "invalid_quantity",
        perPerson
          ? `La cantidad de invitados va de 1 a ${MAX_LINE_QUANTITY}.`
          : `La cantidad va de 1 a ${MAX_LINE_QUANTITY}.`,
      );

    let variant: QuoteVariant | null = null;
    if (line.variantId) {
      variant = input.variants.get(line.variantId) ?? null;
      if (!variant || variant.productId !== product.id || (variant.archived && !input.alreadySold))
        throw fail("variant_not_found", `Esa variante no es de «${product.name}».`);
      if (!variant.isActive && !input.alreadySold)
        throw fail(
          "variant_inactive",
          `«${variant.name}» de «${product.name}» no está a la venta.`,
        );
    }

    const price = resolveUnitPrice({
      product,
      variant,
      locationId: input.locationId,
      rules: input.rules.get(product.id) ?? [],
      at: line.useAt ?? input.purchasedAt,
      holidays: input.holidays,
      timeZone: input.timeZone,
    });

    let bundle = {
      unitSurcharge: "0.00",
      eventSurcharge: "0.00",
      components: [] as BundleComponent[],
    };
    if (isBundle(product.type)) {
      try {
        bundle = resolveBundleSelection({
          groups: input.groups.get(product.id) ?? [],
          selections: line.selections,
          units: quantity,
          persons: quantity,
        });
      } catch (error) {
        if (error instanceof BundleError) throw fail("invalid_option", error.message);
        throw error;
      }
    } else if (line.selections && Object.keys(line.selections).length > 0) {
      throw fail("invalid_option", `«${product.name}» no tiene opciones para elegir.`);
    }

    return {
      product,
      variant,
      quantity,
      price,
      bundle,
      unitPrice: toDbMoney(addMoney(price.price, bundle.unitSurcharge)),
      useAt: line.useAt ?? null,
    };
  });

  const units = prepared.reduce((sum, line) => sum + line.quantity, 0);
  if (units > MAX_UNITS)
    throw new QuoteError("too_many_units", `Una compra tiene hasta ${MAX_UNITS} unidades.`);

  let promoted;
  try {
    promoted = applyPromotions({
      lines: prepared.map((line) => ({
        productId: line.product.id,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        useAt: line.useAt,
      })),
      promotions: input.promotions,
      locationId: input.locationId,
      purchasedAt: input.purchasedAt,
      channel: input.channel,
      holidays: input.holidays,
      timeZone: input.timeZone,
    });
  } catch (error) {
    if (error instanceof PromotionEngineError) throw new QuoteError(error.code, error.message);
    throw error;
  }

  const lines: QuoteLine[] = prepared.map((line, index) => {
    const result = promoted.lines[index];
    return {
      productId: line.product.id,
      productName: line.product.name,
      variantId: line.variant?.id ?? null,
      variantName: line.variant?.name ?? null,
      quantity: line.quantity,
      price: line.price.price,
      priceSource: line.price.source,
      ruleName: line.price.ruleName,
      unitSurcharge: line.bundle.unitSurcharge,
      eventSurcharge: line.bundle.eventSurcharge,
      unitPrice: line.unitPrice,
      components: line.bundle.components,
      discounts: result.discounts,
      total: toDbMoney(addMoney(result.total, line.bundle.eventSurcharge)),
    };
  });
  const listTotal = sumMoney(
    prepared.map((line) =>
      addMoney(mulMoney(line.unitPrice, String(line.quantity)), line.bundle.eventSurcharge),
    ),
  );
  const total = sumMoney(lines.map((line) => line.total));
  return {
    lines,
    listTotal: toDbMoney(listTotal),
    discountTotal: toDbMoney(subMoney(listTotal, total)),
    total: toDbMoney(total),
  };
}
