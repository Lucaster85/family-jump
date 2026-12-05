import { and, asc, count, eq, isNull } from "drizzle-orm";
import { nowUtc } from "../dates";
import type { DbExecutor } from "../db/client";
import { businessUnits, productCategories, products } from "../db/schema";
import { newId } from "../ids";
import {
  buildCategoryTree,
  CatalogError,
  checkCategoryPlacement,
  checkReorder,
  countLabel,
  isNameTaken,
  type BusinessUnitInput,
  type CategoryInput,
} from "./categories";

/**
 * Unidades de negocio y categorías en la base (plan de la etapa 3, paso CA1). Reciben la transacción de
 * la acción: todo lo que escriben va junto o no va. No validan permisos: eso lo hace la acción
 * (`authorize` con `catalog.manage`).
 *
 * Las listas de hermanas se leen con bloqueo (`FOR UPDATE`): dos personas que cargan a la vez no
 * repiten un nombre ni una posición.
 */

// ── Unidades de negocio ─────────────────────────────────────────────────────

/** Unidades de negocio no archivadas, en el orden de la lista. */
export async function listBusinessUnits(db: DbExecutor) {
  return db
    .select({ id: businessUnits.id, name: businessUnits.name, position: businessUnits.position })
    .from(businessUnits)
    .where(isNull(businessUnits.archivedAt))
    .orderBy(asc(businessUnits.position), asc(businessUnits.name));
}

async function activeUnitsLocked(db: DbExecutor) {
  return db
    .select({ id: businessUnits.id, name: businessUnits.name, position: businessUnits.position })
    .from(businessUnits)
    .where(isNull(businessUnits.archivedAt))
    .orderBy(asc(businessUnits.position))
    .for("update");
}

/** Crea una unidad (al final de la lista) o la renombra. Devuelve su identificador. */
export async function saveBusinessUnit(
  db: DbExecutor,
  input: BusinessUnitInput,
  id?: string,
): Promise<string> {
  const units = await activeUnitsLocked(db);
  if (id && !units.some((unit) => unit.id === id))
    throw new CatalogError("unit_not_found", "Esa unidad de negocio ya no existe.");
  if (isNameTaken(input.name, units, id))
    throw new CatalogError("duplicate_name", `Ya hay una unidad de negocio «${input.name}».`);
  if (id) {
    await db.update(businessUnits).set({ name: input.name }).where(eq(businessUnits.id, id));
    return id;
  }
  const newUnitId = newId();
  const position = Math.max(0, ...units.map((unit) => unit.position)) + 1;
  await db.insert(businessUnits).values({ id: newUnitId, name: input.name, position });
  return newUnitId;
}

/**
 * Archiva una unidad. Falla si la usa un producto o una categoría no archivados, o si es la última que
 * queda.
 */
export async function archiveBusinessUnit(db: DbExecutor, id: string): Promise<void> {
  const units = await activeUnitsLocked(db);
  if (!units.some((unit) => unit.id === id))
    throw new CatalogError("unit_not_found", "Esa unidad de negocio ya no existe.");
  if (units.length === 1)
    throw new CatalogError(
      "last_unit",
      "Es la única unidad de negocio: tiene que quedar al menos una.",
    );
  const [{ value: inProducts }] = await db
    .select({ value: count() })
    .from(products)
    .where(and(eq(products.businessUnitId, id), isNull(products.archivedAt)));
  if (inProducts > 0)
    throw new CatalogError(
      "unit_in_use",
      `La usan ${countLabel(inProducts, "producto", "productos")}. Pasalos a otra unidad antes de archivarla.`,
    );
  const [{ value: categories }] = await db
    .select({ value: count() })
    .from(productCategories)
    .where(
      and(eq(productCategories.defaultBusinessUnitId, id), isNull(productCategories.archivedAt)),
    );
  if (categories > 0)
    throw new CatalogError(
      "unit_in_use",
      `La usan ${countLabel(categories, "categoría", "categorías")}. Pasalas a otra unidad antes de archivarla.`,
    );
  await db.update(businessUnits).set({ archivedAt: nowUtc() }).where(eq(businessUnits.id, id));
}

/** Guarda el orden de las unidades: recibe la lista completa de identificadores en el orden nuevo. */
export async function reorderBusinessUnits(db: DbExecutor, ids: readonly string[]): Promise<void> {
  const units = await activeUnitsLocked(db);
  checkReorder(
    units.map((unit) => unit.id),
    ids,
  );
  for (const [index, unitId] of ids.entries()) {
    await db
      .update(businessUnits)
      .set({ position: index + 1 })
      .where(eq(businessUnits.id, unitId));
  }
}

// ── Categorías ──────────────────────────────────────────────────────────────

const categoryColumns = {
  id: productCategories.id,
  name: productCategories.name,
  parentId: productCategories.parentId,
  defaultBusinessUnitId: productCategories.defaultBusinessUnitId,
  position: productCategories.position,
};

/** Árbol de categorías no archivadas (dos niveles), en el orden de la lista. */
export async function listCategoryTree(db: DbExecutor) {
  const rows = await db
    .select(categoryColumns)
    .from(productCategories)
    .where(isNull(productCategories.archivedAt));
  return buildCategoryTree(rows);
}

/** Hermanas no archivadas de una madre (o las de primer nivel), con bloqueo. */
async function siblingsLocked(db: DbExecutor, parentId: string | null) {
  return db
    .select(categoryColumns)
    .from(productCategories)
    .where(
      and(
        parentId === null
          ? isNull(productCategories.parentId)
          : eq(productCategories.parentId, parentId),
        isNull(productCategories.archivedAt),
      ),
    )
    .orderBy(asc(productCategories.position))
    .for("update");
}

async function requireActiveCategory(db: DbExecutor, id: string) {
  const [row] = await db
    .select(categoryColumns)
    .from(productCategories)
    .where(and(eq(productCategories.id, id), isNull(productCategories.archivedAt)))
    .limit(1)
    .for("update");
  return row ?? null;
}

async function activeChildrenCount(db: DbExecutor, id: string) {
  const [{ value }] = await db
    .select({ value: count() })
    .from(productCategories)
    .where(and(eq(productCategories.parentId, id), isNull(productCategories.archivedAt)));
  return value;
}

async function checkBusinessUnit(db: DbExecutor, id: string | null) {
  if (!id) return;
  const [row] = await db
    .select({ id: businessUnits.id })
    .from(businessUnits)
    .where(and(eq(businessUnits.id, id), isNull(businessUnits.archivedAt)))
    .limit(1);
  if (!row) throw new CatalogError("unit_not_found", "La unidad de negocio elegida ya no existe.");
}

/**
 * Crea una categoría (al final de sus hermanas) o la edita. Si cambia de madre, pasa al final de la
 * lista nueva. Devuelve su identificador.
 */
export async function saveCategory(
  db: DbExecutor,
  input: CategoryInput,
  id?: string,
): Promise<string> {
  const current = id ? await requireActiveCategory(db, id) : null;
  if (id && !current) throw new CatalogError("category_not_found", "Esa categoría ya no existe.");

  const parent = input.parentId ? await requireActiveCategory(db, input.parentId) : null;
  if (input.parentId && !parent)
    throw new CatalogError("category_not_found", "La categoría elegida como madre ya no existe.");
  checkCategoryPlacement({
    categoryId: id,
    parent,
    hasChildren: id ? (await activeChildrenCount(db, id)) > 0 : false,
  });
  await checkBusinessUnit(db, input.defaultBusinessUnitId);

  const siblings = await siblingsLocked(db, input.parentId);
  if (isNameTaken(input.name, siblings, id))
    throw new CatalogError(
      "duplicate_name",
      parent
        ? `«${parent.name}» ya tiene una subcategoría «${input.name}».`
        : `Ya hay una categoría «${input.name}».`,
    );
  const atEnd = Math.max(0, ...siblings.map((sibling) => sibling.position)) + 1;

  if (current && id) {
    const moved = current.parentId !== input.parentId;
    await db
      .update(productCategories)
      .set({
        name: input.name,
        parentId: input.parentId,
        defaultBusinessUnitId: input.defaultBusinessUnitId,
        ...(moved ? { position: atEnd } : {}),
      })
      .where(eq(productCategories.id, id));
    return id;
  }
  const categoryId = newId();
  await db.insert(productCategories).values({
    id: categoryId,
    name: input.name,
    parentId: input.parentId,
    defaultBusinessUnitId: input.defaultBusinessUnitId,
    position: atEnd,
  });
  return categoryId;
}

/** Archiva una categoría. Falla si tiene subcategorías o productos no archivados. */
export async function archiveCategory(db: DbExecutor, id: string): Promise<void> {
  const current = await requireActiveCategory(db, id);
  if (!current) throw new CatalogError("category_not_found", "Esa categoría ya no existe.");
  const children = await activeChildrenCount(db, id);
  if (children > 0)
    throw new CatalogError(
      "category_in_use",
      `Tiene ${countLabel(children, "subcategoría", "subcategorías")}. Archivalas o pasalas a otra categoría antes de archivarla.`,
    );
  const [{ value: inProducts }] = await db
    .select({ value: count() })
    .from(products)
    .where(and(eq(products.categoryId, id), isNull(products.archivedAt)));
  if (inProducts > 0)
    throw new CatalogError(
      "category_in_use",
      `Tiene ${countLabel(inProducts, "producto", "productos")}. Pasalos a otra categoría o archivalos antes de archivarla.`,
    );
  await db
    .update(productCategories)
    .set({ archivedAt: nowUtc() })
    .where(eq(productCategories.id, id));
}

/** Guarda el orden de las categorías de una misma madre (o las de primer nivel). */
export async function reorderCategories(
  db: DbExecutor,
  parentId: string | null,
  ids: readonly string[],
): Promise<void> {
  if (parentId && !(await requireActiveCategory(db, parentId)))
    throw new CatalogError("category_not_found", "Esa categoría ya no existe.");
  const siblings = await siblingsLocked(db, parentId);
  checkReorder(
    siblings.map((sibling) => sibling.id),
    ids,
  );
  for (const [index, categoryId] of ids.entries()) {
    await db
      .update(productCategories)
      .set({ position: index + 1 })
      .where(eq(productCategories.id, categoryId));
  }
}
