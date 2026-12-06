import { addMoney, mulMoney, subMoney, sumMoney, toDbMoney } from "../money";
import type { QuoteResult } from "../pricing/quote";

/**
 * La foto del momento de una venta (plan de la etapa 4, sección 4.4; `09`, 2.3): por cada línea del
 * cálculo (`quoteCart`), una línea de venta con nombre, unidad de negocio, IVA, precio de lista, de dónde
 * salió el precio, cantidad, descuentos y total; los componentes del combo como líneas hijas en cero; y
 * cada promoción aplicada como un descuento. Pura.
 */

export interface CatalogFacts {
  name: string;
  businessUnitId: string;
  vatRate: string;
}

export interface SnapshotDiscount {
  kind: "promotion" | "manual";
  promotionId: string | null;
  label: string;
  percent: string | null;
  amount: string;
  scope: "item" | "sale";
  discountGroup: string | null;
  reason: string | null;
  authorizedBy: string | null;
}

export interface SnapshotLine {
  productId: string;
  productVariantId: string | null;
  productName: string;
  variantName: string | null;
  businessUnitId: string;
  vatRate: string;
  quantity: number;
  unitListPrice: string;
  listTotal: string;
  discountTotal: string;
  total: string;
  priceSource: "rule" | "variant" | "base" | "component";
  priceRuleName: string | null;
  useAt: Date | null;
  discounts: SnapshotDiscount[];
  children: Omit<SnapshotLine, "children" | "discounts">[];
}

/** Un descuento manual ya repartido en una línea (sección 4.5, desde RS7). */
export interface ManualLineDiscount {
  lineIndex: number;
  label: string;
  percent: string | null;
  amount: string;
  scope: "item" | "sale";
  discountGroup: string | null;
  reason: string;
  authorizedBy: string | null;
}

/** "2.000" → 2. Las cantidades de un combo son enteras (si no, se redondea, nunca menos de 1). */
function componentQuantity(text: string): number {
  return Math.max(1, Math.round(Number(text)));
}

export function saleLinesFromQuote(
  quote: QuoteResult,
  catalog: ReadonlyMap<string, CatalogFacts>,
  options: {
    useAt?: ReadonlyMap<number, Date | null>;
    manual?: readonly ManualLineDiscount[];
  } = {},
): SnapshotLine[] {
  const facts = (productId: string) => {
    const found = catalog.get(productId);
    if (!found) throw new Error(`Falta el producto ${productId} para la foto de la venta.`);
    return found;
  };
  return quote.lines.map((line, index) => {
    const product = facts(line.productId);
    const listTotal = addMoney(
      mulMoney(line.unitPrice, String(line.quantity)),
      line.eventSurcharge,
    );
    const manual = (options.manual ?? []).filter((m) => m.lineIndex === index);
    const promotionDiscounts: SnapshotDiscount[] = line.discounts.map((discount) => ({
      kind: "promotion",
      promotionId: discount.promotionId,
      label: discount.label,
      percent: null,
      amount: toDbMoney(discount.amount),
      scope: "item",
      discountGroup: null,
      reason: null,
      authorizedBy: null,
    }));
    const manualDiscounts: SnapshotDiscount[] = manual.map((m) => ({
      kind: "manual",
      promotionId: null,
      label: m.label,
      percent: m.percent,
      amount: toDbMoney(m.amount),
      scope: m.scope,
      discountGroup: m.discountGroup,
      reason: m.reason,
      authorizedBy: m.authorizedBy,
    }));
    const discounts = [...promotionDiscounts, ...manualDiscounts];
    const discountTotal = sumMoney(discounts.map((d) => d.amount));
    const useAt = options.useAt?.get(index) ?? null;
    return {
      productId: line.productId,
      productVariantId: line.variantId,
      productName: line.productName.slice(0, 120),
      variantName: line.variantName,
      businessUnitId: product.businessUnitId,
      vatRate: product.vatRate,
      quantity: line.quantity,
      unitListPrice: toDbMoney(line.unitPrice),
      listTotal: toDbMoney(listTotal),
      discountTotal: toDbMoney(discountTotal),
      total: toDbMoney(subMoney(listTotal, discountTotal)),
      priceSource: line.priceSource,
      priceRuleName: line.ruleName,
      useAt,
      discounts,
      children: line.components.map((component) => {
        const child = facts(component.productId);
        return {
          productId: component.productId,
          productVariantId: component.productVariantId,
          productName: child.name.slice(0, 120),
          variantName: null,
          businessUnitId: child.businessUnitId,
          vatRate: child.vatRate,
          quantity: componentQuantity(component.quantity),
          unitListPrice: "0.00",
          listTotal: "0.00",
          discountTotal: "0.00",
          total: "0.00",
          priceSource: "component" as const,
          priceRuleName: null,
          useAt,
        };
      }),
    };
  });
}
