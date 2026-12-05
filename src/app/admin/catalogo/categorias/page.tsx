import { listBusinessUnits, listCategoryTree } from "@/core/catalog";
import { CategoriesManager } from "@/modules/catalog/components/categories-manager";
import { requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { PageHeader } from "@/ui";

export const metadata = { title: "Categorías" };

export default async function CategoriesPage() {
  await requirePermission("catalog.manage");
  const db = getActionRuntime().getDb();
  const [tree, units] = await Promise.all([listCategoryTree(db), listBusinessUnits(db)]);
  return (
    <>
      <PageHeader
        title="Categorías"
        description="Cómo se agrupan los productos y a qué rubro pertenecen."
        helpTopic="unidades-de-negocio-y-categorias"
      />
      <CategoriesManager
        tree={tree.map((category) => ({
          id: category.id,
          name: category.name,
          parentId: category.parentId,
          defaultBusinessUnitId: category.defaultBusinessUnitId,
          children: category.children.map((child) => ({
            id: child.id,
            name: child.name,
            parentId: child.parentId,
            defaultBusinessUnitId: child.defaultBusinessUnitId,
          })),
        }))}
        units={units.map((unit) => ({ id: unit.id, name: unit.name }))}
      />
    </>
  );
}
