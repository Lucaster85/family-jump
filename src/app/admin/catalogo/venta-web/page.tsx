import { listWebSaleProducts } from "@/core/catalog";
import { WebSaleManager } from "@/modules/catalog/components/web-sale-manager";
import { productScope } from "@/modules/catalog/scope";
import { requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { PageHeader } from "@/ui";

export const metadata = { title: "Venta web" };

/** Pausa rápida de la venta web (plan de la etapa 4, paso RS9). `catalog.web_pause`, con PIN. */
export default async function WebSalePage() {
  await requirePermission("catalog.web_pause");
  const db = getActionRuntime().getDb();
  const scope = await productScope();
  const products = await listWebSaleProducts(db, scope.types);
  return (
    <>
      <PageHeader
        title="Venta web"
        description="Pausá lo que se agotó: deja de verse en la reserva online. Cada cambio pide tu PIN."
        helpTopic="pausar-la-venta-web"
      />
      <WebSaleManager products={products.map((p) => ({ ...p, type: p.type as never }))} />
    </>
  );
}
