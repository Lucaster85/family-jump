import Link from "next/link";
import { listPrice, listProducts } from "@/core/catalog";
import { configuredJumpIds } from "@/core/bookings";
import { ProductList } from "@/modules/catalog/components/product-list";
import { productFormOptions } from "@/modules/catalog/queries";
import { productScope } from "@/modules/catalog/scope";
import { listMedia } from "@/modules/web/media";
import { requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { PageHeader, icons } from "@/ui";

export const metadata = { title: "Productos" };

export default async function ProductsPage() {
  await requirePermission("catalog.manage");
  const db = getActionRuntime().getDb();
  const scope = await productScope();
  const [rows, { categories }, media] = await Promise.all([
    listProducts(db, scope),
    productFormOptions(db),
    scope.cms ? listMedia(db) : Promise.resolve(null),
  ]);
  const configured = await configuredJumpIds(
    db,
    rows.filter((row) => row.type === "timed_service").map((row) => row.id),
  );
  return (
    <>
      <PageHeader
        title="Productos"
        description="Todo lo que se vende, agrupado por categoría. Precios con IVA incluido."
        helpTopic="cargar-un-producto-y-sus-variantes"
        action={
          <Link
            href="/admin/catalogo/nuevo"
            className="inline-flex min-h-11 items-center gap-2 rounded-ui bg-brand px-4 font-medium text-brand-foreground hover:opacity-90"
          >
            <icons.Plus className="size-5" aria-hidden /> Nuevo producto
          </Link>
        }
      />
      <ProductList
        items={rows.map((row) => {
          const { price, from } = listPrice(row.basePrice, row.variants);
          return {
            id: row.id,
            name: row.name,
            type: row.type,
            sku: row.sku,
            categoryId: row.categoryId,
            imageMediaId: row.imageMediaId,
            price,
            priceFrom: from,
            sellWeb: row.sellWeb,
            sellPos: row.sellPos,
            archived: row.archived,
            missingJumpConfig: row.type === "timed_service" && !configured.has(row.id),
          };
        })}
        categories={categories}
        types={[...scope.types]}
        media={media}
      />
    </>
  );
}
