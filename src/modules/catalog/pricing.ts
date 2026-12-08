import { and, asc, eq, inArray, isNull, or } from "drizzle-orm";
import { promotionLabel, toData, toPromotionRow } from "@/core/catalog";
import { businessDate } from "@/core/dates";
import type { DbExecutor } from "@/core/db/client";
import {
  bundleGroupOptions,
  bundleGroups,
  holidays,
  priceRules,
  productVariants,
  products,
  promotionProducts,
  promotions,
} from "@/core/db/schema";
import { businessTimeZone } from "@/core/hours";
import type { BundleGroupData, QuantityBasis } from "@/core/pricing/bundles";
import type { PriceRuleData } from "@/core/pricing/price";
import type { PromotionData, SaleChannel } from "@/core/pricing/promotions";
import {
  quote,
  type QuoteInput,
  type QuoteLineInput,
  type QuoteProduct,
  type QuoteResult,
  type QuoteVariant,
} from "@/core/pricing/quote";

/**
 * `quoteCart` (plan de la etapa 3, paso CA6): **la única forma de calcular un precio para cobrar**. La usan
 * "Probar precios" y, desde la etapa 4, la reserva y la caja. Lee de la base **solo** lo que necesita la
 * compra (los productos de las líneas, sus variantes, grupos y opciones, sus reglas de todas las sedes y de
 * la sede de la venta, las promociones que pueden aplicar en esa sede y los feriados de las fechas de uso)
 * y llama a `quote`. Una prueba estructural verifica que nada más use el motor.
 */

export interface CartInput {
  lines: QuoteLineInput[];
  locationId: string;
  purchasedAt: Date;
  channel: SaleChannel;
  /** Recalcular algo ya vendido: no exige que siga a la venta (ver `QuoteInput`). */
  alreadySold?: boolean;
}

export async function quoteCart(db: DbExecutor, input: CartInput): Promise<QuoteResult> {
  const timeZone = await businessTimeZone(db);
  const productIds = [...new Set(input.lines.map((line) => line.productId))];
  if (productIds.length === 0)
    return { lines: [], listTotal: "0.00", discountTotal: "0.00", total: "0.00" };

  const [productRows, variantRows, ruleRows] = await Promise.all([
    db.select().from(products).where(inArray(products.id, productIds)),
    db.select().from(productVariants).where(inArray(productVariants.productId, productIds)),
    db
      .select()
      .from(priceRules)
      .where(
        and(
          inArray(priceRules.productId, productIds),
          isNull(priceRules.archivedAt),
          or(isNull(priceRules.locationId), eq(priceRules.locationId, input.locationId)),
        ),
      ),
  ]);

  // Combos y paquetes: sus grupos y opciones no archivados.
  const bundleIds = productRows
    .filter((p) => p.type === "combo" || p.type === "event_package")
    .map((p) => p.id);
  const groupRows = bundleIds.length
    ? await db
        .select()
        .from(bundleGroups)
        .where(
          and(inArray(bundleGroups.bundleProductId, bundleIds), isNull(bundleGroups.archivedAt)),
        )
        .orderBy(asc(bundleGroups.position))
    : [];
  const optionRows = groupRows.length
    ? await db
        .select()
        .from(bundleGroupOptions)
        .where(
          and(
            inArray(
              bundleGroupOptions.bundleGroupId,
              groupRows.map((g) => g.id),
            ),
            isNull(bundleGroupOptions.archivedAt),
          ),
        )
        .orderBy(asc(bundleGroupOptions.position))
    : [];

  // Promociones que pueden aplicar en esta sede y a estos productos.
  const promotionRows = await db
    .selectDistinct({ promotion: promotions })
    .from(promotions)
    .innerJoin(promotionProducts, eq(promotionProducts.promotionId, promotions.id))
    .where(
      and(
        eq(promotions.isActive, true),
        isNull(promotions.archivedAt),
        or(isNull(promotions.locationId), eq(promotions.locationId, input.locationId)),
        inArray(promotionProducts.productId, productIds),
      ),
    );
  const promotionIds = promotionRows.map((row) => row.promotion.id);
  const promoProducts = promotionIds.length
    ? await db
        .select({
          promotionId: promotionProducts.promotionId,
          productId: promotionProducts.productId,
        })
        .from(promotionProducts)
        .where(inArray(promotionProducts.promotionId, promotionIds))
    : [];

  // Feriados de las fechas de uso (y de la compra).
  const dates = [
    ...new Set(
      [input.purchasedAt, ...input.lines.map((line) => line.useAt ?? input.purchasedAt)].map((at) =>
        businessDate(at, timeZone),
      ),
    ),
  ];
  const holidayRows = await db
    .select({ date: holidays.date })
    .from(holidays)
    .where(inArray(holidays.date, dates));

  const quoteInput: QuoteInput = {
    lines: input.lines,
    alreadySold: input.alreadySold,
    locationId: input.locationId,
    purchasedAt: input.purchasedAt,
    channel: input.channel,
    products: new Map<string, QuoteProduct>(
      productRows.map((p) => [
        p.id,
        {
          id: p.id,
          name: p.name,
          type: p.type,
          basePrice: p.basePrice,
          sellWeb: p.sellWeb,
          sellPos: p.sellPos,
          archived: p.archivedAt !== null,
        },
      ]),
    ),
    variants: new Map<string, QuoteVariant>(
      variantRows.map((v) => [
        v.id,
        {
          id: v.id,
          productId: v.productId,
          name: v.name,
          price: v.price,
          isActive: v.isActive,
          archived: v.archivedAt !== null,
        },
      ]),
    ),
    groups: new Map<string, BundleGroupData[]>(
      bundleIds.map((bundleId) => [
        bundleId,
        groupRows
          .filter((g) => g.bundleProductId === bundleId)
          .map((g) => ({
            id: g.id,
            name: g.name,
            minChoices: g.minChoices,
            maxChoices: g.maxChoices,
            options: optionRows
              .filter((o) => o.bundleGroupId === g.id)
              .map((o) => ({
                id: o.id,
                productId: o.productId,
                productVariantId: o.productVariantId,
                quantity: o.quantity,
                quantityBasis: o.quantityBasis as QuantityBasis,
                surcharge: o.surcharge,
                isDefault: o.isDefault,
              })),
          })),
      ]),
    ),
    rules: new Map<string, PriceRuleData[]>(
      productIds.map((id) => [id, ruleRows.filter((r) => r.productId === id).map(toData)]),
    ),
    promotions: promotionRows.map(({ promotion }) => {
      const row = toPromotionRow(promotion);
      return {
        id: row.id,
        name: row.name,
        label: promotionLabel(row),
        type: row.type,
        buyQuantity: row.buyQuantity,
        payQuantity: row.payQuantity,
        percent: row.percent,
        amount: row.amount,
        minQuantity: row.minQuantity,
        channelWeb: row.channelWeb,
        channelPos: row.channelPos,
        window: {
          weekdays: row.weekdays,
          timeFrom: row.timeFrom,
          timeTo: row.timeTo,
          dateFrom: row.dateFrom,
          dateTo: row.dateTo,
          holidayMode: row.holidayMode,
        },
        saleStartsAt: row.saleStartsAt,
        saleEndsAt: row.saleEndsAt,
        combinable: row.combinable,
        isActive: row.isActive,
        locationId: row.locationId,
        position: row.position,
        productIds: promoProducts.filter((p) => p.promotionId === row.id).map((p) => p.productId),
      } satisfies PromotionData;
    }),
    holidays: new Set(holidayRows.map((h) => h.date)),
    timeZone,
  };
  return quote(quoteInput);
}
