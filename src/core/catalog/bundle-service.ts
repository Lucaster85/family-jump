import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { nowUtc } from "../dates";
import type { DbExecutor } from "../db/client";
import { bundleGroupOptions, bundleGroups, products, productVariants } from "../db/schema";
import { newId } from "../ids";
import type { QuantityBasis } from "../pricing/bundles";
import {
  allowedBases,
  BundleRuleError,
  checkGroupChoices,
  isBundleType,
  MAX_GROUPS,
  MAX_OPTIONS,
  optionProductTypes,
  type BundleGroupInput,
  type BundleOptionInput,
  type BundleType,
} from "./bundles";
import { CatalogError, checkReorder } from "./categories";
import { requireActiveProduct, type ProductScope } from "./product-service";
import type { ProductType } from "./products";

/**
 * Grupos y opciones de un combo o de un paquete en la base (plan de la etapa 3, paso CA3). Cada función
 * verifica que el grupo y la opción sean del producto indicado. Un grupo siempre tiene al menos una
 * opción: se crea con la primera.
 */

function rule(fn: () => void): void {
  try {
    fn();
  } catch (error) {
    if (error instanceof BundleRuleError) throw new CatalogError(error.code, error.message);
    throw error;
  }
}

async function requireBundle(db: DbExecutor, productId: string, scope: ProductScope) {
  const product = await requireActiveProduct(db, productId, scope);
  if (!isBundleType(product.type))
    throw new CatalogError(
      "not_a_bundle",
      "Solo los combos y los paquetes de evento se arman con grupos.",
    );
  return { ...product, type: product.type as BundleType };
}

async function activeGroups(db: DbExecutor, productId: string) {
  return db
    .select()
    .from(bundleGroups)
    .where(and(eq(bundleGroups.bundleProductId, productId), isNull(bundleGroups.archivedAt)))
    .orderBy(asc(bundleGroups.position))
    .for("update");
}

async function activeOptions(db: DbExecutor, groupId: string) {
  return db
    .select()
    .from(bundleGroupOptions)
    .where(
      and(eq(bundleGroupOptions.bundleGroupId, groupId), isNull(bundleGroupOptions.archivedAt)),
    )
    .orderBy(asc(bundleGroupOptions.position))
    .for("update");
}

async function requireGroup(db: DbExecutor, productId: string, groupId: string) {
  const group = (await activeGroups(db, productId)).find((g) => g.id === groupId);
  if (!group) throw new CatalogError("group_not_found", "Ese grupo no es de este producto.");
  return group;
}

/** La opción: un producto que puede ir adentro, con su variante (si se fija) y su base de cantidad. */
async function checkOption(
  db: DbExecutor,
  bundle: { id: string; type: BundleType },
  input: BundleOptionInput,
  scope: ProductScope,
): Promise<{ quantityBasis: QuantityBasis }> {
  const allowed = optionProductTypes(bundle.type).filter((type) => scope.types.includes(type));
  const [product] = await db
    .select({ id: products.id, type: products.type, archivedAt: products.archivedAt })
    .from(products)
    .where(eq(products.id, input.productId))
    .limit(1);
  if (!product || product.archivedAt)
    throw new CatalogError("option_product_not_found", "El producto elegido ya no se vende.");
  if (product.id === bundle.id)
    throw new CatalogError("option_is_bundle", "Un producto no puede ir adentro de sí mismo.");
  if (!allowed.includes(product.type as ProductType))
    throw new CatalogError(
      "option_type_not_allowed",
      bundle.type === "combo"
        ? "En un combo van productos o saltos: un combo no lleva otro combo ni un paquete."
        : "En un paquete van productos, saltos o combos: un paquete no lleva otro paquete.",
    );
  if (input.productVariantId) {
    const [variant] = await db
      .select({ id: productVariants.id })
      .from(productVariants)
      .where(
        and(
          eq(productVariants.id, input.productVariantId),
          eq(productVariants.productId, input.productId),
          isNull(productVariants.archivedAt),
        ),
      )
      .limit(1);
    if (!variant)
      throw new CatalogError("variant_not_found", "La variante elegida no es de ese producto.");
  }
  const bases = allowedBases(bundle.type);
  // En un combo la pantalla no pregunta la base: siempre es por unidad.
  if (bundle.type === "combo") return { quantityBasis: "per_unit" };
  if (!bases.includes(input.quantityBasis))
    throw new CatalogError(
      "invalid_basis",
      "En un paquete, cada cosa va por persona o por evento.",
    );
  return { quantityBasis: input.quantityBasis };
}

function optionColumns(input: BundleOptionInput, quantityBasis: QuantityBasis) {
  return {
    productId: input.productId,
    productVariantId: input.productVariantId,
    quantity: input.quantity,
    quantityBasis,
    surcharge: input.surcharge,
    isDefault: input.isDefault,
  };
}

/**
 * Un combo puede incluir **un solo salto** entre todas las opciones de todos sus grupos (etapa 4, RS1:
 * la reserva lo hace ocupar el aforo de ese salto). `exceptOptionId`: la opción que se está editando.
 */
async function checkSingleJump(
  db: DbExecutor,
  bundle: { id: string; type: BundleType },
  input: BundleOptionInput,
  exceptOptionId?: string,
): Promise<void> {
  if (bundle.type !== "combo") return;
  const [product] = await db
    .select({ type: products.type })
    .from(products)
    .where(eq(products.id, input.productId))
    .limit(1);
  if (product?.type !== "timed_service") return;
  const jumps = await db
    .select({ id: bundleGroupOptions.id })
    .from(bundleGroupOptions)
    .innerJoin(bundleGroups, eq(bundleGroups.id, bundleGroupOptions.bundleGroupId))
    .innerJoin(products, eq(products.id, bundleGroupOptions.productId))
    .where(
      and(
        eq(bundleGroups.bundleProductId, bundle.id),
        isNull(bundleGroups.archivedAt),
        isNull(bundleGroupOptions.archivedAt),
        eq(products.type, "timed_service"),
      ),
    );
  if (jumps.some((option) => option.id !== exceptOptionId))
    throw new CatalogError("one_jump_per_combo", "Un combo puede incluir un solo salto.");
}

// ── Grupos ──────────────────────────────────────────────────────────────────

/** Crea un grupo (al final, con su primera opción) o lo edita. Devuelve su identificador. */
export async function saveBundleGroup(
  db: DbExecutor,
  productId: string,
  input: BundleGroupInput,
  scope: ProductScope,
  options: { groupId?: string; firstOption?: BundleOptionInput } = {},
): Promise<string> {
  const bundle = await requireBundle(db, productId, scope);
  const groups = await activeGroups(db, productId);
  if (options.groupId) {
    const group = groups.find((g) => g.id === options.groupId);
    if (!group) throw new CatalogError("group_not_found", "Ese grupo no es de este producto.");
    const current = await activeOptions(db, group.id);
    rule(() =>
      checkGroupChoices({
        ...input,
        optionCount: current.length,
        defaultCount: current.filter((o) => o.isDefault).length,
      }),
    );
    await db.update(bundleGroups).set(input).where(eq(bundleGroups.id, group.id));
    return group.id;
  }

  if (groups.length >= MAX_GROUPS)
    throw new CatalogError("too_many_groups", `Un producto tiene hasta ${MAX_GROUPS} grupos.`);
  if (!options.firstOption)
    throw new CatalogError("missing_option", "Un grupo se crea con su primera opción.");
  const first = options.firstOption;
  const { quantityBasis } = await checkOption(db, bundle, first, scope);
  await checkSingleJump(db, bundle, first);
  rule(() =>
    checkGroupChoices({ ...input, optionCount: 1, defaultCount: first.isDefault ? 1 : 0 }),
  );
  const groupId = newId();
  await db.insert(bundleGroups).values({
    id: groupId,
    bundleProductId: productId,
    ...input,
    position: Math.max(0, ...groups.map((g) => g.position)) + 1,
  });
  await db.insert(bundleGroupOptions).values({
    id: newId(),
    bundleGroupId: groupId,
    ...optionColumns(first, quantityBasis),
    position: 1,
  });
  return groupId;
}

export async function archiveBundleGroup(
  db: DbExecutor,
  productId: string,
  groupId: string,
  scope: ProductScope,
) {
  await requireBundle(db, productId, scope);
  await requireGroup(db, productId, groupId);
  await db.update(bundleGroups).set({ archivedAt: nowUtc() }).where(eq(bundleGroups.id, groupId));
}

export async function reorderBundleGroups(
  db: DbExecutor,
  productId: string,
  ids: readonly string[],
  scope: ProductScope,
) {
  await requireBundle(db, productId, scope);
  const groups = await activeGroups(db, productId);
  checkReorder(
    groups.map((g) => g.id),
    ids,
  );
  for (const [index, groupId] of ids.entries())
    await db
      .update(bundleGroups)
      .set({ position: index + 1 })
      .where(eq(bundleGroups.id, groupId));
}

// ── Opciones ────────────────────────────────────────────────────────────────

/** Crea (al final) o edita una opción de un grupo del producto. */
export async function saveBundleOption(
  db: DbExecutor,
  productId: string,
  groupId: string,
  input: BundleOptionInput,
  scope: ProductScope,
  optionId?: string,
): Promise<string> {
  const bundle = await requireBundle(db, productId, scope);
  const group = await requireGroup(db, productId, groupId);
  const current = await activeOptions(db, groupId);
  if (optionId && !current.some((o) => o.id === optionId))
    throw new CatalogError("option_not_found", "Esa opción no es de este grupo.");
  if (!optionId && current.length >= MAX_OPTIONS)
    throw new CatalogError("too_many_options", `Un grupo tiene hasta ${MAX_OPTIONS} opciones.`);
  const { quantityBasis } = await checkOption(db, bundle, input, scope);
  await checkSingleJump(db, bundle, input, optionId);
  const after = [
    ...current.filter((o) => o.id !== optionId).map((o) => o.isDefault),
    input.isDefault,
  ];
  rule(() =>
    checkGroupChoices({
      name: group.name,
      minChoices: group.minChoices,
      maxChoices: group.maxChoices,
      optionCount: after.length,
      defaultCount: after.filter(Boolean).length,
    }),
  );
  if (optionId) {
    await db
      .update(bundleGroupOptions)
      .set(optionColumns(input, quantityBasis))
      .where(eq(bundleGroupOptions.id, optionId));
    return optionId;
  }
  const id = newId();
  await db.insert(bundleGroupOptions).values({
    id,
    bundleGroupId: groupId,
    ...optionColumns(input, quantityBasis),
    position: Math.max(0, ...current.map((o) => o.position)) + 1,
  });
  return id;
}

/** Saca una opción. Un grupo no se queda sin opciones ni con un máximo que ya no se puede cumplir. */
export async function archiveBundleOption(
  db: DbExecutor,
  productId: string,
  groupId: string,
  optionId: string,
  scope: ProductScope,
) {
  await requireBundle(db, productId, scope);
  const group = await requireGroup(db, productId, groupId);
  const current = await activeOptions(db, groupId);
  if (!current.some((o) => o.id === optionId))
    throw new CatalogError("option_not_found", "Esa opción no es de este grupo.");
  const left = current.filter((o) => o.id !== optionId);
  if (left.length === 0)
    throw new CatalogError(
      "last_option",
      "Es la única opción del grupo: si no va más, archivá el grupo.",
    );
  rule(() =>
    checkGroupChoices({
      name: group.name,
      minChoices: group.minChoices,
      maxChoices: group.maxChoices,
      optionCount: left.length,
      defaultCount: left.filter((o) => o.isDefault).length,
    }),
  );
  await db
    .update(bundleGroupOptions)
    .set({ archivedAt: nowUtc() })
    .where(eq(bundleGroupOptions.id, optionId));
}

export async function reorderBundleOptions(
  db: DbExecutor,
  productId: string,
  groupId: string,
  ids: readonly string[],
  scope: ProductScope,
) {
  await requireBundle(db, productId, scope);
  await requireGroup(db, productId, groupId);
  const current = await activeOptions(db, groupId);
  checkReorder(
    current.map((o) => o.id),
    ids,
  );
  for (const [index, optionId] of ids.entries())
    await db
      .update(bundleGroupOptions)
      .set({ position: index + 1 })
      .where(eq(bundleGroupOptions.id, optionId));
}

// ── Lectura ─────────────────────────────────────────────────────────────────

/**
 * Los grupos no archivados de un combo o paquete, con sus opciones no archivadas, el nombre del producto
 * de cada opción (y si ya no se vende) y el de su variante.
 */
export async function listBundleGroups(db: DbExecutor, productId: string) {
  const groups = await db
    .select()
    .from(bundleGroups)
    .where(and(eq(bundleGroups.bundleProductId, productId), isNull(bundleGroups.archivedAt)))
    .orderBy(asc(bundleGroups.position));
  if (groups.length === 0) return [];
  const options = await db
    .select({
      option: bundleGroupOptions,
      productName: products.name,
      productArchivedAt: products.archivedAt,
      variantName: productVariants.name,
    })
    .from(bundleGroupOptions)
    .innerJoin(products, eq(products.id, bundleGroupOptions.productId))
    .leftJoin(productVariants, eq(productVariants.id, bundleGroupOptions.productVariantId))
    .where(
      and(
        inArray(
          bundleGroupOptions.bundleGroupId,
          groups.map((g) => g.id),
        ),
        isNull(bundleGroupOptions.archivedAt),
      ),
    )
    .orderBy(asc(bundleGroupOptions.position));
  return groups.map((group) => ({
    id: group.id,
    name: group.name,
    minChoices: group.minChoices,
    maxChoices: group.maxChoices,
    options: options
      .filter((row) => row.option.bundleGroupId === group.id)
      .map((row) => ({
        id: row.option.id,
        productId: row.option.productId,
        productName: row.productName,
        productArchived: row.productArchivedAt !== null,
        productVariantId: row.option.productVariantId,
        variantName: row.variantName,
        quantity: row.option.quantity,
        quantityBasis: row.option.quantityBasis as QuantityBasis,
        surcharge: row.option.surcharge,
        isDefault: row.option.isDefault,
      })),
  }));
}

/** Variantes no archivadas de los productos que pueden ser opción (para elegir una variante fija). */
export async function listOptionVariants(db: DbExecutor) {
  const rows = await db
    .select({
      productId: productVariants.productId,
      id: productVariants.id,
      name: productVariants.name,
    })
    .from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(and(isNull(productVariants.archivedAt), isNull(products.archivedAt)))
    .orderBy(asc(productVariants.position));
  const byProduct: Record<string, { id: string; name: string }[]> = {};
  for (const row of rows) (byProduct[row.productId] ??= []).push({ id: row.id, name: row.name });
  return byProduct;
}
