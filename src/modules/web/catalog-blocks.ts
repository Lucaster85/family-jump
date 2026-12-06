import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import {
  productCard,
  promotionCard,
  promotionLabel,
  promotionStatus,
  toData,
  toPromotionRow,
  type CatalogBlockView,
  type PublicImage,
  type WebProductData,
} from "@/core/catalog";
import { businessDate, nowUtc } from "@/core/dates";
import type { DbExecutor } from "@/core/db/client";
import {
  businessHours,
  holidays,
  locations,
  mediaAssets,
  priceRules,
  productVariants,
  products,
  promotions,
} from "@/core/db/schema";
import { businessTimeZone } from "@/core/hours";
import type { Block } from "@/core/web/blocks";
import { cachedContent } from "@/core/web/content-cache";
import { addDays, mapHours, weekStartOf } from "@/core/pricing/week-map";
import { toMediaView } from "./media";

/**
 * Datos del catálogo para los bloques "Precios y packs" y "Promociones" (plan de la etapa 3, paso CA7).
 * Lo leído de la base se guarda con la caché de contenido (las acciones del catálogo la vacían al cambiar
 * un precio o una promoción); el estado de cada promoción se calcula **al dibujar**, así una promoción
 * programada aparece sola cuando empieza.
 */

const MAX_PROMOTIONS = 8;

interface RawProduct extends WebProductData {
  id: string;
}

interface RawPromotion {
  locationId: string | null;
  isActive: boolean;
  saleStartsAt: Date | null;
  saleEndsAt: Date | null;
  useDateFrom: string | null;
  useDateTo: string | null;
  label: string;
  name: string;
  publicDescription: string | null;
  image: PublicImage | null;
  window: Parameters<typeof promotionCard>[0]["window"];
}

interface RawCatalog {
  products: RawProduct[];
  promotions: RawPromotion[];
  holidays: [string, string][];
  hours: { start: number; end: number };
  timeZone: string;
}

const publicImage = (row: typeof mediaAssets.$inferSelect | undefined): PublicImage | null => {
  if (!row || row.kind !== "image") return null;
  const view = toMediaView(row);
  return {
    fullUrl: view.fullUrl,
    altText: view.altText,
    width: view.width,
    height: view.height,
    sources: view.sources,
  };
};

async function readCatalog(db: DbExecutor, productIds: string[], withPromotions: boolean) {
  const timeZone = await businessTimeZone(db);
  const today = businessDate(nowUtc(), timeZone);
  const monday = weekStartOf(today);
  const [productRows, variantRows, ruleRows, promotionRows, holidayRows, hoursRows] =
    await Promise.all([
      productIds.length
        ? db
            .select()
            .from(products)
            .where(and(inArray(products.id, productIds), isNull(products.archivedAt)))
        : Promise.resolve([]),
      productIds.length
        ? db
            .select()
            .from(productVariants)
            .where(
              and(
                inArray(productVariants.productId, productIds),
                isNull(productVariants.archivedAt),
                eq(productVariants.isActive, true),
              ),
            )
            .orderBy(asc(productVariants.position))
        : Promise.resolve([]),
      productIds.length
        ? db
            .select()
            .from(priceRules)
            .where(and(inArray(priceRules.productId, productIds), isNull(priceRules.archivedAt)))
        : Promise.resolve([]),
      withPromotions
        ? db
            .select()
            .from(promotions)
            .where(
              and(
                isNull(promotions.archivedAt),
                eq(promotions.isActive, true),
                eq(promotions.showOnWeb, true),
              ),
            )
            .orderBy(asc(promotions.position))
        : Promise.resolve([]),
      db.select({ date: holidays.date, name: holidays.name }).from(holidays),
      db
        .select({ opensAt: businessHours.opensAt, closesAt: businessHours.closesAt })
        .from(businessHours)
        .innerJoin(locations, eq(locations.id, businessHours.locationId))
        .where(and(eq(locations.isActive, true), isNull(locations.archivedAt))),
    ]);
  const imageIds = [
    ...productRows.map((p) => p.imageMediaId),
    ...promotionRows.map((p) => p.imageMediaId),
  ].filter((id): id is string => Boolean(id));
  const images = imageIds.length
    ? await db.select().from(mediaAssets).where(inArray(mediaAssets.id, imageIds))
    : [];
  const imageOf = (id: string | null) => publicImage(images.find((m) => m.id === id));
  const sunday = addDays(monday, 6);

  const raw: RawCatalog = {
    timeZone,
    hours: mapHours(hoursRows),
    holidays: holidayRows
      .filter((h) => h.date >= monday && h.date <= sunday)
      .map((h) => [h.date, h.name]),
    products: productRows.map((p) => ({
      id: p.id,
      name: p.name,
      shortDescription: p.shortDescription,
      basePrice: p.basePrice,
      image: imageOf(p.imageMediaId),
      variants: variantRows
        .filter((v) => v.productId === p.id)
        .map((v) => ({ id: v.id, name: v.name, price: v.price })),
      rules: ruleRows.filter((r) => r.productId === p.id).map(toData),
    })),
    promotions: promotionRows.map((row) => {
      const promotion = toPromotionRow(row);
      return {
        locationId: promotion.locationId,
        isActive: promotion.isActive,
        saleStartsAt: promotion.saleStartsAt,
        saleEndsAt: promotion.saleEndsAt,
        useDateFrom: promotion.dateFrom,
        useDateTo: promotion.dateTo,
        label: promotionLabel(promotion),
        name: promotion.name,
        publicDescription: promotion.publicDescription,
        image: imageOf(promotion.imageMediaId),
        window: {
          weekdays: promotion.weekdays,
          timeFrom: promotion.timeFrom,
          timeTo: promotion.timeTo,
          dateFrom: promotion.dateFrom,
          dateTo: promotion.dateTo,
          holidayMode: promotion.holidayMode,
        },
      };
    }),
  };
  return raw;
}

const text = (value: unknown) => (typeof value === "string" ? value : "");
const ids = (value: unknown) =>
  Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];

/**
 * Las vistas de los bloques del catálogo de una página, por identificador de bloque. Vacío si la página no
 * tiene ninguno. `cache`: falso en la vista previa del administrador.
 */
export async function loadCatalogBlocks(
  db: DbExecutor,
  blocks: readonly Pick<Block, "id" | "type" | "data">[],
  options: { cache: boolean } = { cache: true },
): Promise<Record<string, CatalogBlockView>> {
  const catalogBlocks = blocks.filter((b) => b.type === "products" || b.type === "promotions");
  if (catalogBlocks.length === 0) return {};
  const productIds = [
    ...new Set(catalogBlocks.flatMap((b) => (b.type === "products" ? ids(b.data.productIds) : []))),
  ].sort();
  const withPromotions = catalogBlocks.some((b) => b.type === "promotions");
  const read = () => readCatalog(db, productIds, withPromotions);
  const raw = options.cache
    ? await cachedContent(
        `catalog:${withPromotions ? "p" : ""}:${productIds.join(",")}`,
        async () => ({
          value: await read(),
        }),
      )
    : await read();

  const now = nowUtc();
  const today = businessDate(now, raw.timeZone);
  const holidayMap = new Map(raw.holidays);
  const views: Record<string, CatalogBlockView> = {};
  for (const block of catalogBlocks) {
    const locationId = text(block.data.locationId) || null;
    if (block.type === "products") {
      const cards = ids(block.data.productIds).flatMap((productId) => {
        const product = raw.products.find((p) => p.id === productId);
        // Un producto archivado se saltea en la web.
        if (!product) return [];
        return [
          productCard(
            {
              ...product,
              // Sin sede en el bloque: las reglas de todas las sedes; con una sede: las generales y las de esa.
              rules: locationId
                ? product.rules.filter((r) => r.locationId === null || r.locationId === locationId)
                : product.rules,
            },
            {
              mode: block.data.priceDisplay === "detail" ? "detail" : "from",
              today,
              holidays: holidayMap,
              hours: raw.hours,
            },
          ),
        ];
      });
      views[block.id] = { kind: "products", cards };
    } else {
      const cards = raw.promotions
        .filter((p) => !locationId || p.locationId === null || p.locationId === locationId)
        .filter((p) => promotionStatus(p, now, raw.timeZone) === "active")
        .slice(0, MAX_PROMOTIONS)
        .map(promotionCard);
      views[block.id] = { kind: "promotions", cards };
    }
  }
  return views;
}

/**
 * Tarjetas "Desde $X" de unos productos (nombre, descripción corta, imagen y precio): las usa la reserva
 * web (etapa 4, RS8) con el mismo cálculo que los bloques del catálogo.
 */
export async function loadProductCards(db: DbExecutor, productIds: string[]) {
  const raw = await readCatalog(db, productIds, false);
  const timeZone = raw.timeZone;
  const today = businessDate(nowUtc(), timeZone);
  return new Map(
    raw.products.map((product) => [
      product.id,
      productCard(product, {
        mode: "from",
        today,
        holidays: new Map(raw.holidays),
        hours: raw.hours,
      }),
    ]),
  );
}
