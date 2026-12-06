import { notFound } from "next/navigation";
import {
  getProductDetail,
  isBundleType,
  listActiveLocations,
  listBundleGroups,
  listPriceRules,
  loadWeekMap,
  listOptionVariants,
  listPriceHistory,
  optionProductTypes,
  PRODUCT_TYPE_LABELS,
} from "@/core/catalog";
import { businessTimeZone } from "@/core/hours";
import { getJumpConfig, requireZone } from "@/core/bookings";
import { getSetting } from "@/core/settings";
import { isModuleEnabled } from "@/core/modules";
import { businessDate, formatDateTime, nowUtc } from "@/core/dates";
import { ProductDetail } from "@/modules/catalog/components/product-detail";
import { productFormOptions } from "@/modules/catalog/queries";
import { productScope } from "@/modules/catalog/scope";
import { listMedia } from "@/modules/web/media";
import { requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { PageHeader } from "@/ui";

export const metadata = { title: "Producto" };

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("catalog.manage");
  const { id } = await params;
  const db = getActionRuntime().getDb();
  const scope = await productScope();
  const detail = await getProductDetail(db, id, scope);
  if (!detail) notFound();
  const { product, variants } = detail;
  const bundleType = isBundleType(product.type) ? product.type : null;
  const [{ categories, units }, media, history, timeZone, groups, variantsByProduct] =
    await Promise.all([
      productFormOptions(db),
      scope.cms ? listMedia(db) : Promise.resolve(null),
      listPriceHistory(db, id),
      businessTimeZone(db),
      bundleType ? listBundleGroups(db, id) : Promise.resolve([]),
      bundleType ? listOptionVariants(db) : Promise.resolve({}),
    ]);
  const archived = product.archivedAt !== null;
  const jump = product.type === "timed_service" ? await loadJump(id) : undefined;
  const today = businessDate(nowUtc(), timeZone);
  const [rules, activeLocations, map] = archived
    ? [[], [], null]
    : await Promise.all([
        listPriceRules(db, id),
        listActiveLocations(db),
        loadWeekMap(db, id, { date: today, variantId: null, locationId: null }, scope),
      ]);
  return (
    <>
      <PageHeader
        title={product.name}
        description={PRODUCT_TYPE_LABELS[product.type]}
        helpTopic="cargar-un-producto-y-sus-variantes"
      />
      <ProductDetail
        id={product.id}
        type={product.type}
        archived={archived}
        value={{
          name: product.name,
          categoryId: product.categoryId,
          businessUnitId: product.businessUnitId,
          basePrice: product.basePrice,
          vatRate: product.vatRate === "10_5" ? "10_5" : "21",
          sku: product.sku ?? "",
          shortDescription: product.shortDescription ?? "",
          description: product.description ?? "",
          imageMediaId: product.imageMediaId,
          sellWeb: product.sellWeb,
          sellPos: product.sellPos,
        }}
        variants={variants}
        history={history.map((entry) => ({
          id: entry.id,
          whenText: formatDateTime(entry.createdAt, timeZone),
          summary: entry.summary,
          price: entry.price,
          by: entry.by,
        }))}
        categories={categories}
        units={units}
        media={media}
        bundle={
          bundleType
            ? {
                groups,
                variantsByProduct,
                optionCodes: optionProductTypes(bundleType).filter((t) => scope.types.includes(t)),
              }
            : undefined
        }
        pricing={map ? { rules, locations: activeLocations, map, today } : undefined}
        jump={jump}
      />
    </>
  );
}

/** La configuración de salto (etapa 4, RS1): el tipo `timed_service` solo existe con `bookings` prendido. */
async function loadJump(productId: string) {
  const db = getActionRuntime().getDb();
  const [row, consentsEnabled, settings] = await Promise.all([
    getJumpConfig(db, productId),
    isModuleEnabled("consents"),
    getSetting("business.bookings"),
  ]);
  const zoneName = row
    ? await requireZone(db, row.zoneId).then(
        (z) => z.name,
        () => "",
      )
    : "";
  return {
    config: row
      ? {
          zoneId: row.zoneId,
          zoneName,
          slotCount: row.slotCount,
          personsPerUnit: row.personsPerUnit,
          requiresConsent: row.requiresConsent,
          arrivalMinutes: row.arrivalMinutes,
          minAge: row.minAge,
          maxAge: row.maxAge,
        }
      : null,
    defaultArrivalMinutes: settings.defaultArrivalMinutes,
    consentsEnabled,
  };
}
