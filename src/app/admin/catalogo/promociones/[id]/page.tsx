import { notFound } from "next/navigation";
import {
  getPromotion,
  listActiveLocations,
  PROMOTION_STATUS_LABELS,
  PROMOTION_STATUS_TONES,
  promotionLabel,
  promotionStatus,
} from "@/core/catalog";
import { nowUtc } from "@/core/dates";
import { businessTimeZone } from "@/core/hours";
import { PromotionForm } from "@/modules/catalog/components/promotion-form";
import { promotionFormValue } from "@/modules/catalog/promotion-view";
import { productFormOptions } from "@/modules/catalog/queries";
import { productScope } from "@/modules/catalog/scope";
import { listMedia } from "@/modules/web/media";
import { requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { PageHeader } from "@/ui";

export const metadata = { title: "Promoción" };

export default async function PromotionPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("promotions.manage");
  const { id } = await params;
  const db = getActionRuntime().getDb();
  const detail = await getPromotion(db, id);
  if (!detail) notFound();
  const scope = await productScope();
  const [{ categories }, locations, media, timeZone] = await Promise.all([
    productFormOptions(db),
    listActiveLocations(db),
    scope.cms ? listMedia(db) : Promise.resolve(null),
    businessTimeZone(db),
  ]);
  const { promotion } = detail;
  const status = promotionStatus(
    { ...promotion, useDateFrom: promotion.dateFrom, useDateTo: promotion.dateTo },
    nowUtc(),
    timeZone,
  );
  return (
    <>
      <PageHeader
        title={promotion.name}
        description={promotionLabel(promotion)}
        helpTopic="promociones"
      />
      <PromotionForm
        key={JSON.stringify(promotion)}
        promotionId={promotion.id}
        initial={promotionFormValue(promotion, timeZone)}
        initialProducts={detail.products}
        isActive={promotion.isActive}
        status={{
          label: PROMOTION_STATUS_LABELS[status],
          tone: PROMOTION_STATUS_TONES[status],
          expired: status === "expired",
        }}
        categories={categories.map((c) => ({ id: c.id, label: c.label }))}
        locations={locations}
        media={media}
        timeZone={timeZone}
      />
    </>
  );
}
