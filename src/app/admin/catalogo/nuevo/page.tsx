import { NewProductForm } from "@/modules/catalog/components/new-product";
import { productFormOptions } from "@/modules/catalog/queries";
import { productScope } from "@/modules/catalog/scope";
import { listMedia } from "@/modules/web/media";
import { requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { PageHeader } from "@/ui";

export const metadata = { title: "Nuevo producto" };

export default async function NewProductPage() {
  await requirePermission("catalog.manage");
  const db = getActionRuntime().getDb();
  const scope = await productScope();
  const [{ categories, units }, media] = await Promise.all([
    productFormOptions(db),
    scope.cms ? listMedia(db) : Promise.resolve(null),
  ]);
  return (
    <>
      <PageHeader title="Nuevo producto" helpTopic="cargar-un-producto-y-sus-variantes" />
      <NewProductForm
        types={[...scope.types]}
        categories={categories}
        units={units}
        media={media}
      />
    </>
  );
}
