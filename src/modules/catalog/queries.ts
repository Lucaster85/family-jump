import { listBusinessUnits, listCategoryTree } from "@/core/catalog";
import type { DbExecutor } from "@/core/db/client";
import type { CategoryOption, UnitOption } from "./components/product-fields";

/**
 * Categorías para elegir en un producto ("Salto" y "Salto › Entradas", en el orden de la lista) y las
 * unidades de negocio no archivadas.
 */
export async function productFormOptions(
  db: DbExecutor,
): Promise<{ categories: CategoryOption[]; units: UnitOption[] }> {
  const [tree, units] = await Promise.all([listCategoryTree(db), listBusinessUnits(db)]);
  const categories = tree.flatMap((root) => [
    { id: root.id, label: root.name, defaultBusinessUnitId: root.defaultBusinessUnitId },
    ...root.children.map((child) => ({
      id: child.id,
      label: `${root.name} › ${child.name}`,
      defaultBusinessUnitId: child.defaultBusinessUnitId,
    })),
  ]);
  return { categories, units: units.map((unit) => ({ id: unit.id, name: unit.name })) };
}
