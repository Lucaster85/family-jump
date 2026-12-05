import { and, asc, eq, inArray, isNull, or } from "drizzle-orm";
import { audit, type AuditActor } from "../audit/audit";
import { fromLocalInput, nowUtc } from "../dates";
import type { DbExecutor, Transaction } from "../db/client";
import {
  mediaAssets,
  productCategories,
  products,
  promotionProducts,
  promotions,
} from "../db/schema";
import { newId } from "../ids";
import type { HolidayMode } from "../pricing/window";
import { CatalogError, checkReorder } from "./categories";
import { listActiveLocations } from "./price-rule-service";
import type { ProductScope } from "./product-service";
import {
  MAX_PROMOTION_PRODUCTS,
  promotionStatus,
  type PromotionInput,
  type PromotionType,
} from "./promotions";

/**
 * Promociones en la base (plan de la etapa 3, paso CA5). Cada cambio queda en `audit_log` con qué
 * cambió, porque cambia lo que se cobra. Reciben la transacción de la acción.
 */

export interface PromotionContext {
  actor: AuditActor;
  timeZone: string;
  scope: ProductScope;
}

type Row = typeof promotions.$inferSelect;

const notFound = () => new CatalogError("promotion_not_found", "Esa promoción ya no existe.");

async function requirePromotion(db: DbExecutor, id: string) {
  const [row] = await db
    .select()
    .from(promotions)
    .where(and(eq(promotions.id, id), isNull(promotions.archivedAt)))
    .limit(1)
    .for("update");
  if (!row) throw notFound();
  return row;
}

async function productIdsOf(db: DbExecutor, promotionId: string): Promise<string[]> {
  const rows = await db
    .select({ productId: promotionProducts.productId })
    .from(promotionProducts)
    .where(eq(promotionProducts.promotionId, promotionId));
  return rows.map((row) => row.productId);
}

/** Los productos tienen que existir, no estar archivados y ser de un tipo disponible. */
async function checkProducts(db: DbExecutor, ids: readonly string[], scope: ProductScope) {
  const unique = [...new Set(ids)];
  if (unique.length > MAX_PROMOTION_PRODUCTS)
    throw new CatalogError(
      "too_many_products",
      `Una promoción tiene hasta ${MAX_PROMOTION_PRODUCTS} productos.`,
    );
  if (unique.length === 0) return unique;
  const found = await db
    .select({ id: products.id, type: products.type })
    .from(products)
    .where(and(inArray(products.id, unique), isNull(products.archivedAt)));
  const valid = found.filter((p) => scope.types.includes(p.type as never));
  if (valid.length !== unique.length)
    throw new CatalogError("product_not_found", "Uno de los productos elegidos ya no se vende.");
  return unique;
}

function checkActivation(
  promotion: { channelWeb: boolean; channelPos: boolean },
  productCount: number,
) {
  if (!promotion.channelWeb && !promotion.channelPos)
    throw new CatalogError(
      "no_channel",
      "Para activarla, elegí al menos un canal: la web o el local.",
    );
  if (productCount === 0)
    throw new CatalogError(
      "no_products",
      "Para activarla, sumá al menos un producto. Sin productos se puede guardar en pausa.",
    );
}

async function checkLocation(db: DbExecutor, locationId: string | null) {
  if (!locationId) return;
  if (!(await listActiveLocations(db)).some((l) => l.id === locationId))
    throw new CatalogError("location_not_found", "La sede elegida no está activa.");
}

async function resolveImage(
  db: DbExecutor,
  requested: string | null,
  current: string | null,
  cms: boolean,
) {
  if (!cms) return current;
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

function columns(input: PromotionInput, timeZone: string) {
  return {
    name: input.name,
    publicDescription: input.publicDescription,
    showOnWeb: input.showOnWeb,
    type: input.type,
    buyQuantity: input.buyQuantity,
    payQuantity: input.payQuantity,
    percent: input.percent,
    amount: input.amount,
    minQuantity: input.minQuantity,
    channelWeb: input.channelWeb,
    channelPos: input.channelPos,
    weekdays: input.weekdays,
    timeFrom: input.timeFrom,
    timeTo: input.timeTo,
    useDateFrom: input.dateFrom,
    useDateTo: input.dateTo,
    holidayMode: input.holidayMode,
    saleStartsAt: input.saleStartsAt ? fromLocalInput(input.saleStartsAt, timeZone) : null,
    saleEndsAt: input.saleEndsAt ? fromLocalInput(input.saleEndsAt, timeZone) : null,
    combinable: input.combinable,
    locationId: input.locationId,
  };
}

/** Lo que se guarda en la auditoría: los datos que cambian lo que se cobra (sin la descripción). */
function auditView(row: Partial<Row>, productIds?: string[]) {
  const { createdAt, updatedAt, createdBy, updatedBy, ...rest } = row as Row;
  void createdAt;
  void updatedAt;
  void createdBy;
  void updatedBy;
  return productIds ? { ...rest, productIds } : rest;
}

const record = (
  db: DbExecutor,
  context: PromotionContext,
  action: string,
  entityId: string | null,
  before: unknown,
  after: unknown,
) =>
  audit(db as Transaction, {
    actor: context.actor,
    action,
    entityType: "promotion",
    entityId,
    before,
    after,
  });

/** Crea una promoción al final de la lista, con sus productos. Activa solo si tiene canal y productos. */
export async function createPromotion(
  db: DbExecutor,
  input: PromotionInput,
  options: { productIds: string[]; isActive: boolean },
  context: PromotionContext,
): Promise<string> {
  await checkLocation(db, input.locationId);
  const productIds = await checkProducts(db, options.productIds, context.scope);
  if (options.isActive) checkActivation(input, productIds.length);
  const imageMediaId = await resolveImage(db, input.imageMediaId, null, context.scope.cms);
  const existing = await db
    .select({ position: promotions.position })
    .from(promotions)
    .for("update");
  const id = newId();
  const values = {
    id,
    ...columns(input, context.timeZone),
    imageMediaId,
    isActive: options.isActive,
    position: Math.max(0, ...existing.map((row) => row.position)) + 1,
  };
  await db.insert(promotions).values(values);
  if (productIds.length)
    await db
      .insert(promotionProducts)
      .values(productIds.map((productId) => ({ id: newId(), promotionId: id, productId })));
  await record(db, context, "promotion.created", id, null, auditView(values as Row, productIds));
  return id;
}

/** Edita los datos (los productos se cambian aparte). */
export async function updatePromotion(
  db: DbExecutor,
  id: string,
  input: PromotionInput,
  context: PromotionContext,
) {
  const before = await requirePromotion(db, id);
  await checkLocation(db, input.locationId);
  if (before.isActive) checkActivation(input, (await productIdsOf(db, id)).length);
  const imageMediaId = await resolveImage(
    db,
    input.imageMediaId,
    before.imageMediaId,
    context.scope.cms,
  );
  const values = { ...columns(input, context.timeZone), imageMediaId };
  await db.update(promotions).set(values).where(eq(promotions.id, id));
  await record(
    db,
    context,
    "promotion.updated",
    id,
    auditView(before),
    auditView({ ...before, ...values }),
  );
}

/** Pausar o activar. Para activarla hace falta un canal y al menos un producto. */
export async function setPromotionActive(
  db: DbExecutor,
  id: string,
  active: boolean,
  context: PromotionContext,
) {
  const before = await requirePromotion(db, id);
  if (active) checkActivation(before, (await productIdsOf(db, id)).length);
  await db.update(promotions).set({ isActive: active }).where(eq(promotions.id, id));
  await record(
    db,
    context,
    active ? "promotion.activated" : "promotion.paused",
    id,
    { isActive: before.isActive },
    { isActive: active },
  );
}

/** Solo las vencidas se archivan. */
export async function archivePromotion(db: DbExecutor, id: string, context: PromotionContext) {
  const before = await requirePromotion(db, id);
  if (promotionStatus(before, nowUtc(), context.timeZone) !== "expired")
    throw new CatalogError(
      "not_expired",
      "Solo se archivan las promociones vencidas. Para que deje de valer, pausala.",
    );
  await db.update(promotions).set({ archivedAt: nowUtc() }).where(eq(promotions.id, id));
  await record(db, context, "promotion.archived", id, auditView(before), null);
}

/** Guarda el orden: recibe la lista completa (no archivadas) en el orden nuevo. */
export async function reorderPromotions(
  db: DbExecutor,
  ids: readonly string[],
  context: PromotionContext,
) {
  const rows = await db
    .select({ id: promotions.id })
    .from(promotions)
    .where(isNull(promotions.archivedAt))
    .orderBy(asc(promotions.position))
    .for("update");
  const before = rows.map((row) => row.id);
  checkReorder(before, ids);
  for (const [index, promotionId] of ids.entries())
    await db
      .update(promotions)
      .set({ position: index + 1 })
      .where(eq(promotions.id, promotionId));
  await record(db, context, "promotion.reordered", null, { order: before }, { order: ids });
}

/** Reemplaza la lista de productos. Una promoción activa no se queda sin productos. */
export async function setPromotionProducts(
  db: DbExecutor,
  id: string,
  productIds: readonly string[],
  context: PromotionContext,
) {
  const promotion = await requirePromotion(db, id);
  const next = await checkProducts(db, productIds, context.scope);
  if (promotion.isActive && next.length === 0)
    throw new CatalogError(
      "no_products",
      "Una promoción activa tiene al menos un producto: pausala antes de sacarlos todos.",
    );
  const before = await productIdsOf(db, id);
  await db.delete(promotionProducts).where(eq(promotionProducts.promotionId, id));
  if (next.length)
    await db
      .insert(promotionProducts)
      .values(next.map((productId) => ({ id: newId(), promotionId: id, productId })));
  await record(
    db,
    context,
    "promotion.products_changed",
    id,
    { productIds: before },
    { productIds: next },
  );
}

/**
 * Suma los productos no archivados de una categoría y de sus subcategorías **en este momento** (R18): un
 * producto que se cargue después no entra solo. Devuelve cuántos sumó.
 */
export async function addCategoryToPromotion(
  db: DbExecutor,
  id: string,
  categoryId: string,
  context: PromotionContext,
): Promise<number> {
  await requirePromotion(db, id);
  const categories = await db
    .select({ id: productCategories.id })
    .from(productCategories)
    .where(
      and(
        isNull(productCategories.archivedAt),
        or(eq(productCategories.id, categoryId), eq(productCategories.parentId, categoryId)),
      ),
    );
  if (!categories.some((c) => c.id === categoryId))
    throw new CatalogError("category_not_found", "Esa categoría ya no existe.");
  const found = await db
    .select({ id: products.id })
    .from(products)
    .where(
      and(
        inArray(
          products.categoryId,
          categories.map((c) => c.id),
        ),
        isNull(products.archivedAt),
        inArray(products.type, [...context.scope.types]),
      ),
    );
  const before = await productIdsOf(db, id);
  const added = found.map((p) => p.id).filter((productId) => !before.includes(productId));
  if (before.length + added.length > MAX_PROMOTION_PRODUCTS)
    throw new CatalogError(
      "too_many_products",
      `Con esa categoría pasaría de ${MAX_PROMOTION_PRODUCTS} productos.`,
    );
  if (added.length)
    await db
      .insert(promotionProducts)
      .values(added.map((productId) => ({ id: newId(), promotionId: id, productId })));
  await record(
    db,
    context,
    "promotion.products_changed",
    id,
    { productIds: before },
    { productIds: [...before, ...added], categoryId },
  );
  return added.length;
}

// ── Lectura ─────────────────────────────────────────────────────────────────

export interface PromotionRow {
  id: string;
  name: string;
  publicDescription: string | null;
  imageMediaId: string | null;
  showOnWeb: boolean;
  type: PromotionType;
  buyQuantity: number | null;
  payQuantity: number | null;
  percent: string | null;
  amount: string | null;
  minQuantity: number | null;
  channelWeb: boolean;
  channelPos: boolean;
  weekdays: string;
  timeFrom: string | null;
  timeTo: string | null;
  dateFrom: string | null;
  dateTo: string | null;
  holidayMode: HolidayMode;
  saleStartsAt: Date | null;
  saleEndsAt: Date | null;
  combinable: boolean;
  isActive: boolean;
  locationId: string | null;
  position: number;
}

export function toPromotionRow(row: Row): PromotionRow {
  return {
    id: row.id,
    name: row.name,
    publicDescription: row.publicDescription,
    imageMediaId: row.imageMediaId,
    showOnWeb: row.showOnWeb,
    type: row.type as PromotionType,
    buyQuantity: row.buyQuantity,
    payQuantity: row.payQuantity,
    percent: row.percent,
    amount: row.amount,
    minQuantity: row.minQuantity,
    channelWeb: row.channelWeb,
    channelPos: row.channelPos,
    weekdays: row.weekdays,
    timeFrom: row.timeFrom ? row.timeFrom.slice(0, 5) : null,
    timeTo: row.timeTo ? row.timeTo.slice(0, 5) : null,
    dateFrom: row.useDateFrom,
    dateTo: row.useDateTo,
    holidayMode: row.holidayMode as HolidayMode,
    saleStartsAt: row.saleStartsAt,
    saleEndsAt: row.saleEndsAt,
    combinable: row.combinable,
    isActive: row.isActive,
    locationId: row.locationId,
    position: row.position,
  };
}

/** Promociones no archivadas, en el orden de la lista. */
export async function listPromotions(db: DbExecutor): Promise<PromotionRow[]> {
  const rows = await db
    .select()
    .from(promotions)
    .where(isNull(promotions.archivedAt))
    .orderBy(asc(promotions.position));
  return rows.map(toPromotionRow);
}

/** Una promoción no archivada con sus productos (nombre incluido). */
export async function getPromotion(db: DbExecutor, id: string) {
  const [row] = await db
    .select()
    .from(promotions)
    .where(and(eq(promotions.id, id), isNull(promotions.archivedAt)))
    .limit(1);
  if (!row) return null;
  const items = await db
    .select({ id: products.id, name: products.name, archivedAt: products.archivedAt })
    .from(promotionProducts)
    .innerJoin(products, eq(products.id, promotionProducts.productId))
    .where(eq(promotionProducts.promotionId, id))
    .orderBy(asc(products.name));
  return {
    promotion: toPromotionRow(row),
    products: items.map((p) => ({ id: p.id, name: p.name, archived: p.archivedAt !== null })),
  };
}
