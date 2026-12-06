import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { businessDate, nowUtc } from "../dates";
import type { DbExecutor } from "../db/client";
import { locations, saleDiscounts, saleItems, sales } from "../db/schema";
import { newId } from "../ids";
import { nextNumber } from "./numbering";
import type { SnapshotLine } from "./snapshot";
import { documentTotals, negate } from "./totals";

/**
 * Ventas como libro contable (plan de la etapa 4, sección 4.4). **Solo `INSERT`**: una venta, sus líneas
 * y sus descuentos nunca se modifican ni se borran (lo verifica una prueba estructural y, en la base, los
 * permisos del usuario de la app). Lo que cambia se corrige con una nota de crédito.
 */

export class SaleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "SaleError";
  }
}

export interface SaleHeader {
  locationId: string;
  bookingId: string | null;
  context: "booking";
  channel: "web" | "pos";
  customerId: string | null;
  organizationId: string | null;
}

async function businessDateOf(db: DbExecutor, locationId: string, at: Date): Promise<string> {
  const [location] = await db
    .select({ timezone: locations.timezone })
    .from(locations)
    .where(eq(locations.id, locationId))
    .limit(1);
  return businessDate(at, location?.timezone ?? "America/Argentina/Buenos_Aires");
}

/** Crea una venta con su número, sus líneas (con las hijas del combo) y sus descuentos. */
export async function createSale(
  db: DbExecutor,
  header: SaleHeader,
  lines: readonly SnapshotLine[],
  options: { now?: Date } = {},
): Promise<{ id: string; number: number; total: string }> {
  const now = options.now ?? nowUtc();
  const number = await nextNumber(db, "sale");
  const totals = documentTotals(lines);
  const id = newId();
  await db.insert(sales).values({
    id,
    kind: "sale",
    number,
    ...header,
    businessDate: await businessDateOf(db, header.locationId, now),
    ...totals,
  });
  for (const line of lines) {
    const itemId = newId();
    const { discounts, children, ...item } = line;
    await db.insert(saleItems).values({ id: itemId, saleId: id, ...item });
    for (const child of children)
      await db
        .insert(saleItems)
        .values({ id: newId(), saleId: id, parentItemId: itemId, ...child });
    for (const discount of discounts)
      await db
        .insert(saleDiscounts)
        .values({ id: newId(), saleId: id, saleItemId: itemId, ...discount });
  }
  return { id, number, total: totals.total };
}

/**
 * Nota de crédito **total** de una venta: un documento `credit` con la misma cantidad en cada línea y los
 * importes en negativo, y sus descuentos espejados. Una venta se acredita una sola vez.
 */
export async function creditSale(
  db: DbExecutor,
  params: { saleId: string; reason: string; now?: Date },
): Promise<{ id: string; number: number; total: string }> {
  const now = params.now ?? nowUtc();
  const [sale] = await db
    .select()
    .from(sales)
    .where(eq(sales.id, params.saleId))
    .limit(1)
    .for("update");
  if (!sale || sale.kind !== "sale")
    throw new SaleError("sale_not_found", "No encontramos esa venta.");
  const [already] = await db
    .select({ id: sales.id })
    .from(sales)
    .where(eq(sales.creditsSaleId, sale.id))
    .limit(1);
  if (already) throw new SaleError("already_credited", "Esa venta ya tiene su nota de crédito.");

  const number = await nextNumber(db, "credit");
  const id = newId();
  await db.insert(sales).values({
    id,
    kind: "credit",
    number,
    creditsSaleId: sale.id,
    reason: params.reason.slice(0, 200),
    locationId: sale.locationId,
    bookingId: sale.bookingId,
    businessDate: await businessDateOf(db, sale.locationId, now),
    context: sale.context,
    channel: sale.channel,
    customerId: sale.customerId,
    organizationId: sale.organizationId,
    listTotal: negate(sale.listTotal),
    discountTotal: negate(sale.discountTotal),
    total: negate(sale.total),
  });
  const items = await db
    .select()
    .from(saleItems)
    .where(eq(saleItems.saleId, sale.id))
    .orderBy(asc(saleItems.parentItemId), asc(saleItems.id));
  const mirrored = new Map<string, string>();
  // Primero las de primer nivel, después las hijas (necesitan el nuevo padre).
  for (const item of [
    ...items.filter((i) => !i.parentItemId),
    ...items.filter((i) => i.parentItemId),
  ]) {
    const newItemId = newId();
    mirrored.set(item.id, newItemId);
    await db.insert(saleItems).values({
      id: newItemId,
      saleId: id,
      parentItemId: item.parentItemId ? (mirrored.get(item.parentItemId) ?? null) : null,
      creditsItemId: item.id,
      productId: item.productId,
      productVariantId: item.productVariantId,
      productName: item.productName,
      variantName: item.variantName,
      businessUnitId: item.businessUnitId,
      vatRate: item.vatRate,
      quantity: item.quantity,
      unitListPrice: item.unitListPrice,
      listTotal: negate(item.listTotal),
      discountTotal: negate(item.discountTotal),
      total: negate(item.total),
      priceSource: item.priceSource,
      priceRuleName: item.priceRuleName,
      useAt: item.useAt,
    });
  }
  const discounts = await db.select().from(saleDiscounts).where(eq(saleDiscounts.saleId, sale.id));
  for (const discount of discounts)
    await db.insert(saleDiscounts).values({
      id: newId(),
      saleId: id,
      saleItemId: mirrored.get(discount.saleItemId)!,
      kind: discount.kind,
      promotionId: discount.promotionId,
      label: discount.label,
      percent: discount.percent,
      amount: negate(discount.amount),
      scope: discount.scope,
      discountGroup: discount.discountGroup,
      reason: discount.reason,
      authorizedBy: discount.authorizedBy,
    });
  return { id, number, total: negate(sale.total) };
}

/** La venta vigente de una reserva: la última venta que no tiene nota de crédito. */
export async function currentSaleOf(db: DbExecutor, bookingId: string) {
  const rows = await db
    .select()
    .from(sales)
    .where(and(eq(sales.bookingId, bookingId), eq(sales.kind, "sale")))
    .orderBy(desc(sales.number));
  if (rows.length === 0) return null;
  const credited = await db
    .select({ creditsSaleId: sales.creditsSaleId })
    .from(sales)
    .where(
      inArray(
        sales.creditsSaleId,
        rows.map((row) => row.id),
      ),
    );
  const creditedIds = new Set(credited.map((row) => row.creditsSaleId));
  return rows.find((row) => !creditedIds.has(row.id)) ?? null;
}

/**
 * El único camino para cambiar lo que cobra una reserva (reprogramar, un descuento después): acredita la
 * venta vigente y crea una venta nueva con el cálculo nuevo.
 */
export async function rebillBooking(
  db: DbExecutor,
  params: {
    bookingId: string;
    header: SaleHeader;
    lines: readonly SnapshotLine[];
    reason: string;
    now?: Date;
  },
) {
  const current = await currentSaleOf(db, params.bookingId);
  const credit = current
    ? await creditSale(db, { saleId: current.id, reason: params.reason, now: params.now })
    : null;
  const sale = await createSale(db, params.header, params.lines, { now: params.now });
  return { credit, sale };
}

/** Los documentos de una reserva (ventas y notas de crédito, en orden) con sus líneas y descuentos. */
export async function documentsOf(db: DbExecutor, bookingId: string) {
  const docs = await db
    .select()
    .from(sales)
    .where(eq(sales.bookingId, bookingId))
    .orderBy(asc(sales.createdAt), asc(sales.kind), asc(sales.number));
  if (docs.length === 0) return [];
  const ids = docs.map((doc) => doc.id);
  const [items, discounts] = await Promise.all([
    db.select().from(saleItems).where(inArray(saleItems.saleId, ids)),
    db.select().from(saleDiscounts).where(inArray(saleDiscounts.saleId, ids)),
  ]);
  return docs.map((doc) => ({
    ...doc,
    items: items
      .filter((item) => item.saleId === doc.id && !item.parentItemId)
      .map((item) => ({
        ...item,
        children: items.filter((child) => child.parentItemId === item.id),
        discounts: discounts.filter((d) => d.saleItemId === item.id),
      })),
  }));
}
