import { and, asc, desc, eq, inArray, isNull, ne } from "drizzle-orm";
import { nowUtc } from "../dates";
import type { DbExecutor } from "../db/client";
import {
  businessUnits,
  mediaAssets,
  productCategories,
  productPriceHistory,
  products,
  productVariants,
  staffMembers,
  users,
} from "../db/schema";
import { newId } from "../ids";
import { compareMoney } from "../money";
import { CatalogError, checkReorder, isNameTaken } from "./categories";
import {
  allowsVariants,
  checkVariants,
  isProductType,
  MAX_VARIANTS,
  ProductRuleError,
  variantsLabel,
  type NewProduct,
  type ProductData,
  type ProductType,
  type VariantInput,
} from "./products";

/**
 * Productos y variantes en la base (plan de la etapa 3, paso CA2). Reciben la transacción de la acción:
 * el producto, sus variantes y su historial van juntos o no van. No validan permisos: eso lo hace la
 * acción (`catalog.manage`).
 *
 * `ProductScope` dice qué tipos existen con los módulos prendidos (R1) y si el módulo `cms` está prendido
 * (la imagen, R20). Un producto de un tipo apagado **no existe** para estas funciones.
 */
export interface ProductScope {
  types: readonly ProductType[];
  cms: boolean;
}

/** Corre una regla pura y convierte su error en el error del catálogo. */
function rule(fn: () => void): void {
  try {
    fn();
  } catch (error) {
    if (error instanceof ProductRuleError) throw new CatalogError(error.code, error.message);
    throw error;
  }
}

const notFound = () => new CatalogError("product_not_found", "Ese producto ya no existe.");

async function findProduct(db: DbExecutor, id: string, scope: ProductScope) {
  const [row] = await db.select().from(products).where(eq(products.id, id)).limit(1).for("update");
  if (!row || !isProductType(row.type) || !scope.types.includes(row.type)) return null;
  return { ...row, type: row.type };
}

/** Producto no archivado, de un tipo que existe con los módulos prendidos (con bloqueo de fila). */
export async function requireActiveProduct(db: DbExecutor, id: string, scope: ProductScope) {
  const row = await findProduct(db, id, scope);
  if (!row || row.archivedAt) throw notFound();
  return row;
}

async function checkPlacement(db: DbExecutor, categoryId: string, businessUnitId: string) {
  const [category] = await db
    .select({ id: productCategories.id })
    .from(productCategories)
    .where(and(eq(productCategories.id, categoryId), isNull(productCategories.archivedAt)))
    .limit(1);
  if (!category) throw new CatalogError("category_not_found", "La categoría elegida ya no existe.");
  const [unit] = await db
    .select({ id: businessUnits.id })
    .from(businessUnits)
    .where(and(eq(businessUnits.id, businessUnitId), isNull(businessUnits.archivedAt)))
    .limit(1);
  if (!unit) throw new CatalogError("unit_not_found", "La unidad de negocio elegida ya no existe.");
}

async function checkSku(db: DbExecutor, sku: string | null, exceptId?: string) {
  if (!sku) return;
  const [taken] = await db
    .select({ name: products.name })
    .from(products)
    .where(and(eq(products.sku, sku), exceptId ? ne(products.id, exceptId) : undefined))
    .limit(1);
  if (taken)
    throw new CatalogError("duplicate_sku", `El código «${sku}» ya lo usa «${taken.name}».`);
}

/** La imagen: solo con `cms`. Apagado, se deja la que tenía (no se borra por no verla). */
async function resolveImage(
  db: DbExecutor,
  requested: string | null,
  current: string | null,
  scope: ProductScope,
): Promise<string | null> {
  if (!scope.cms) return current;
  if (!requested) return null;
  const [media] = await db
    .select({ kind: mediaAssets.kind })
    .from(mediaAssets)
    .where(eq(mediaAssets.id, requested))
    .limit(1);
  if (!media || media.kind !== "image")
    throw new CatalogError("image_not_found", "La foto elegida ya no está en la biblioteca.");
  return requested;
}

export type PriceChange = "base" | "variant" | "rule_created" | "rule_updated" | "rule_archived";

/** Agrega una fila al historial de precios (R11), en la transacción de quien llama. */
export async function addHistory(
  db: DbExecutor,
  entry: {
    productId: string;
    productVariantId?: string | null;
    priceRuleId?: string | null;
    change: PriceChange;
    price: string | null;
    summary: string;
  },
) {
  await db.insert(productPriceHistory).values({
    id: newId(),
    productId: entry.productId,
    productVariantId: entry.productVariantId ?? null,
    priceRuleId: entry.priceRuleId ?? null,
    change: entry.change,
    price: entry.price,
    summary: entry.summary.slice(0, 250),
  });
}

const samePrice = (a: string | null, b: string | null) =>
  a === null || b === null ? a === b : compareMoney(a, b) === 0;

async function nextProductPosition(db: DbExecutor, categoryId: string) {
  const rows = await db
    .select({ position: products.position })
    .from(products)
    .where(eq(products.categoryId, categoryId))
    .for("update");
  return Math.max(0, ...rows.map((row) => row.position)) + 1;
}

function productColumns(data: ProductData) {
  return {
    name: data.name,
    categoryId: data.categoryId,
    businessUnitId: data.businessUnitId,
    basePrice: data.basePrice,
    vatRate: data.vatRate,
    sku: data.sku,
    shortDescription: data.shortDescription,
    description: data.description,
    sellWeb: data.sellWeb,
    sellPos: data.sellPos,
  };
}

// ── Productos ───────────────────────────────────────────────────────────────

/** Crea un producto con sus variantes iniciales y la primera fila del historial. */
export async function createProduct(
  db: DbExecutor,
  input: NewProduct,
  scope: ProductScope,
): Promise<string> {
  if (!scope.types.includes(input.type))
    throw new CatalogError("type_not_available", "Ese tipo de producto no está disponible.");
  rule(() => checkVariants(input.type, input.variants));
  await checkPlacement(db, input.categoryId, input.businessUnitId);
  await checkSku(db, input.sku);
  const imageMediaId = await resolveImage(db, input.imageMediaId, null, scope);

  const id = newId();
  await db.insert(products).values({
    id,
    type: input.type,
    ...productColumns(input),
    imageMediaId,
    position: await nextProductPosition(db, input.categoryId),
  });
  await addHistory(db, {
    productId: id,
    change: "base",
    price: input.basePrice,
    summary: "Precio base",
  });
  for (const [index, variant] of input.variants.entries()) {
    const variantId = newId();
    await db.insert(productVariants).values({
      id: variantId,
      productId: id,
      name: variant.name,
      price: variant.price,
      position: index + 1,
    });
    if (variant.price !== null)
      await addHistory(db, {
        productId: id,
        productVariantId: variantId,
        change: "variant",
        price: variant.price,
        summary: variant.name,
      });
  }
  return id;
}

/** Edita todo menos el tipo (R6). Un cambio del precio base deja una fila en el historial. */
export async function updateProduct(
  db: DbExecutor,
  id: string,
  data: ProductData,
  scope: ProductScope,
): Promise<void> {
  const current = await requireActiveProduct(db, id, scope);
  await checkPlacement(db, data.categoryId, data.businessUnitId);
  await checkSku(db, data.sku, id);
  const imageMediaId = await resolveImage(db, data.imageMediaId, current.imageMediaId, scope);
  const moved = current.categoryId !== data.categoryId;
  await db
    .update(products)
    .set({
      ...productColumns(data),
      imageMediaId,
      ...(moved ? { position: await nextProductPosition(db, data.categoryId) } : {}),
    })
    .where(eq(products.id, id));
  if (!samePrice(current.basePrice, data.basePrice))
    await addHistory(db, {
      productId: id,
      change: "base",
      price: data.basePrice,
      summary: "Precio base",
    });
}

/** Lo saca de la venta y de la web. Las ventas viejas no cambian (guardan su foto del momento). */
export async function archiveProduct(db: DbExecutor, id: string, scope: ProductScope) {
  await requireActiveProduct(db, id, scope);
  await db.update(products).set({ archivedAt: nowUtc() }).where(eq(products.id, id));
}

/** Lo vuelve a la venta. Falla si su categoría o su unidad de negocio están archivadas. */
export async function restoreProduct(db: DbExecutor, id: string, scope: ProductScope) {
  const current = await findProduct(db, id, scope);
  if (!current) throw notFound();
  if (!current.archivedAt) return;
  try {
    await checkPlacement(db, current.categoryId, current.businessUnitId);
  } catch (error) {
    if (error instanceof CatalogError)
      throw new CatalogError(
        "placement_archived",
        error.code === "category_not_found"
          ? "Su categoría está archivada: cambiale la categoría o restaurala antes."
          : "Su unidad de negocio está archivada: cambiásela antes de restaurarlo.",
      );
    throw error;
  }
  await db.update(products).set({ archivedAt: null }).where(eq(products.id, id));
}

/** Guarda el orden de los productos de una categoría (los de tipos apagados no se tocan). */
export async function reorderProducts(
  db: DbExecutor,
  categoryId: string,
  ids: readonly string[],
  scope: ProductScope,
) {
  const rows = await db
    .select({ id: products.id, position: products.position })
    .from(products)
    .where(
      and(
        eq(products.categoryId, categoryId),
        isNull(products.archivedAt),
        inArray(products.type, [...scope.types]),
      ),
    )
    .orderBy(asc(products.position))
    .for("update");
  checkReorder(
    rows.map((row) => row.id),
    ids,
  );
  // Se reparten los mismos lugares que ya ocupaban, en el orden nuevo.
  const slots = rows.map((row) => row.position).sort((a, b) => a - b);
  for (const [index, productId] of ids.entries()) {
    await db.update(products).set({ position: slots[index] }).where(eq(products.id, productId));
  }
}

// ── Variantes ───────────────────────────────────────────────────────────────

async function activeVariants(db: DbExecutor, productId: string) {
  return db
    .select()
    .from(productVariants)
    .where(and(eq(productVariants.productId, productId), isNull(productVariants.archivedAt)))
    .orderBy(asc(productVariants.position))
    .for("update");
}

function requireVariant<T extends { id: string }>(variants: T[], variantId: string): T {
  const variant = variants.find((v) => v.id === variantId);
  if (!variant) throw new CatalogError("variant_not_found", "Esa variante no es de este producto.");
  return variant;
}

/** Crea (al final) o edita una variante. Un cambio de su precio deja una fila en el historial. */
export async function saveVariant(
  db: DbExecutor,
  productId: string,
  input: VariantInput,
  scope: ProductScope,
  variantId?: string,
): Promise<string> {
  const product = await requireActiveProduct(db, productId, scope);
  if (!allowsVariants(product.type))
    throw new CatalogError(
      "variants_not_allowed",
      "Un combo no lleva variantes: se arma con sus grupos.",
    );
  const variants = await activeVariants(db, productId);
  const label = variantsLabel(product.type);
  const current = variantId ? requireVariant(variants, variantId) : null;
  if (!current && variants.length >= MAX_VARIANTS)
    throw new CatalogError(
      "too_many_variants",
      `Un producto tiene hasta ${MAX_VARIANTS} ${label.plural.toLowerCase()}.`,
    );
  if (isNameTaken(input.name, variants, variantId))
    throw new CatalogError(
      "duplicate_variant",
      `Ya hay una ${label.singular} «${input.name}» en este producto.`,
    );

  const id = current?.id ?? newId();
  if (current) {
    await db
      .update(productVariants)
      .set({ name: input.name, price: input.price })
      .where(eq(productVariants.id, id));
  } else {
    await db.insert(productVariants).values({
      id,
      productId,
      name: input.name,
      price: input.price,
      position: Math.max(0, ...variants.map((v) => v.position)) + 1,
    });
  }
  const before = current ? current.price : null;
  if (!samePrice(before, input.price))
    await addHistory(db, {
      productId,
      productVariantId: id,
      change: "variant",
      price: input.price,
      summary: input.name,
    });
  return id;
}

export async function archiveVariant(
  db: DbExecutor,
  productId: string,
  variantId: string,
  scope: ProductScope,
) {
  await requireActiveProduct(db, productId, scope);
  requireVariant(await activeVariants(db, productId), variantId);
  await db
    .update(productVariants)
    .set({ archivedAt: nowUtc() })
    .where(eq(productVariants.id, variantId));
}

/** Prende o apaga una variante sin borrarla (un talle que se agotó). */
export async function setVariantActive(
  db: DbExecutor,
  productId: string,
  variantId: string,
  active: boolean,
  scope: ProductScope,
) {
  await requireActiveProduct(db, productId, scope);
  requireVariant(await activeVariants(db, productId), variantId);
  await db
    .update(productVariants)
    .set({ isActive: active })
    .where(eq(productVariants.id, variantId));
}

export async function reorderVariants(
  db: DbExecutor,
  productId: string,
  ids: readonly string[],
  scope: ProductScope,
) {
  await requireActiveProduct(db, productId, scope);
  const variants = await activeVariants(db, productId);
  checkReorder(
    variants.map((v) => v.id),
    ids,
  );
  for (const [index, variantId] of ids.entries()) {
    await db
      .update(productVariants)
      .set({ position: index + 1 })
      .where(eq(productVariants.id, variantId));
  }
}

// ── Lectura para las pantallas ──────────────────────────────────────────────

/**
 * Todos los productos de los tipos disponibles (archivados incluidos, marcados), con su categoría y sus
 * variantes activas, para la lista con buscador y filtros.
 */
export async function listProducts(db: DbExecutor, scope: ProductScope) {
  if (scope.types.length === 0) return [];
  const rows = await db
    .select({
      id: products.id,
      name: products.name,
      type: products.type,
      sku: products.sku,
      basePrice: products.basePrice,
      sellWeb: products.sellWeb,
      sellPos: products.sellPos,
      imageMediaId: products.imageMediaId,
      categoryId: products.categoryId,
      position: products.position,
      archivedAt: products.archivedAt,
    })
    .from(products)
    .where(inArray(products.type, [...scope.types]))
    .orderBy(asc(products.position), asc(products.name))
    .limit(2000);
  const ids = rows.map((row) => row.id);
  const variants = ids.length
    ? await db
        .select({
          productId: productVariants.productId,
          price: productVariants.price,
          isActive: productVariants.isActive,
        })
        .from(productVariants)
        .where(and(inArray(productVariants.productId, ids), isNull(productVariants.archivedAt)))
    : [];
  return rows.map((row) => ({
    ...row,
    type: row.type as ProductType,
    archived: row.archivedAt !== null,
    variants: variants.filter((v) => v.productId === row.id),
  }));
}

/** Un producto con sus variantes no archivadas. `null` si no existe o su tipo está apagado. */
export async function getProductDetail(db: DbExecutor, id: string, scope: ProductScope) {
  const [row] = await db.select().from(products).where(eq(products.id, id)).limit(1);
  if (!row || !isProductType(row.type) || !scope.types.includes(row.type)) return null;
  const variants = await db
    .select({
      id: productVariants.id,
      name: productVariants.name,
      price: productVariants.price,
      isActive: productVariants.isActive,
    })
    .from(productVariants)
    .where(and(eq(productVariants.productId, id), isNull(productVariants.archivedAt)))
    .orderBy(asc(productVariants.position));
  return { product: { ...row, type: row.type }, variants };
}

/** Historial de precios de un producto, de lo más nuevo a lo más viejo, con el nombre de quien lo hizo. */
export async function listPriceHistory(db: DbExecutor, productId: string) {
  const rows = await db
    .select({
      id: productPriceHistory.id,
      change: productPriceHistory.change,
      price: productPriceHistory.price,
      summary: productPriceHistory.summary,
      createdAt: productPriceHistory.createdAt,
      createdBy: productPriceHistory.createdBy,
      staffFirst: staffMembers.firstName,
      staffLast: staffMembers.lastName,
      userName: users.name,
    })
    .from(productPriceHistory)
    .leftJoin(staffMembers, eq(staffMembers.id, productPriceHistory.createdBy))
    .leftJoin(users, eq(users.id, productPriceHistory.createdBy))
    .where(eq(productPriceHistory.productId, productId))
    .orderBy(desc(productPriceHistory.createdAt), desc(productPriceHistory.id))
    .limit(200);
  return rows.map((row) => ({
    id: row.id,
    change: row.change,
    price: row.price,
    summary: row.summary,
    createdAt: row.createdAt,
    by: row.staffFirst
      ? `${row.staffFirst} ${row.staffLast}`
      : (row.userName ?? (row.createdBy ? "Sin nombre" : "El sistema")),
  }));
}
