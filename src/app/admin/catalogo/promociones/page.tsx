import Link from "next/link";
import { listPromotions } from "@/core/catalog";
import { nowUtc } from "@/core/dates";
import { businessTimeZone } from "@/core/hours";
import { PromotionList } from "@/modules/catalog/components/promotion-list";
import { promotionListItem } from "@/modules/catalog/promotion-view";
import { requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { PageHeader, icons } from "@/ui";

export const metadata = { title: "Promociones" };

export default async function PromotionsPage() {
  await requirePermission("promotions.manage");
  const db = getActionRuntime().getDb();
  const [rows, timeZone] = await Promise.all([listPromotions(db), businessTimeZone(db)]);
  const now = nowUtc();
  return (
    <>
      <PageHeader
        title="Promociones"
        description="Se aplican solas cuando valen: el sistema calcula el descuento al cobrar."
        helpTopic="promociones"
        action={
          <Link
            href="/admin/catalogo/promociones/nueva"
            className="inline-flex min-h-11 items-center gap-2 rounded-ui bg-brand px-4 font-medium text-brand-foreground hover:opacity-90"
          >
            <icons.Plus className="size-5" aria-hidden /> Nueva promoción
          </Link>
        }
      />
      <PromotionList items={rows.map((row) => promotionListItem(row, now, timeZone))} />
    </>
  );
}
