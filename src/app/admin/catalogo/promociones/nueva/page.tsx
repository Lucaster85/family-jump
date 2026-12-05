import { listActiveLocations } from "@/core/catalog";
import { businessTimeZone } from "@/core/hours";
import { EMPTY_PROMOTION, PromotionForm } from "@/modules/catalog/components/promotion-form";
import { productFormOptions } from "@/modules/catalog/queries";
import { productScope } from "@/modules/catalog/scope";
import { listMedia } from "@/modules/web/media";
import { requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { PageHeader } from "@/ui";

export const metadata = { title: "Nueva promoción" };

export default async function NewPromotionPage() {
  await requirePermission("promotions.manage");
  const db = getActionRuntime().getDb();
  const scope = await productScope();
  const [{ categories }, locations, media, timeZone] = await Promise.all([
    productFormOptions(db),
    listActiveLocations(db),
    scope.cms ? listMedia(db) : Promise.resolve(null),
    businessTimeZone(db),
  ]);
  return (
    <>
      <PageHeader title="Nueva promoción" helpTopic="promociones" />
      <PromotionForm
        initial={EMPTY_PROMOTION}
        initialProducts={[]}
        isActive={false}
        categories={categories.map((c) => ({ id: c.id, label: c.label }))}
        locations={locations}
        media={media}
        timeZone={timeZone}
      />
    </>
  );
}
