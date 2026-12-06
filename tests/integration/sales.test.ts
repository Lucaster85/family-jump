import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { mergeCustomers } from "../../src/core/customers";
import {
  numberSequences,
  products,
  saleDiscounts,
  saleItems,
  sales,
} from "../../src/core/db/schema";
import { withTransaction } from "../../src/core/db/transaction";
import {
  bookingBalance,
  createSale,
  creditSale,
  currentSaleOf,
  rebillBooking,
  saleLinesFromQuote,
  type SaleHeader,
} from "../../src/core/sales";
import { quoteCart } from "../../src/modules/catalog/pricing";
import { createTestDb, truncateAll } from "../helpers/db";
import {
  makeBooking,
  makeCombo,
  makeCustomer,
  makeLocation,
  makeProduct,
  makePromotion,
} from "../helpers/factories";

// Ventas como libro contable (plan de la etapa 4, paso RS3).
const testDb = createTestDb();
const { db } = testDb;

beforeEach(async () => {
  await truncateAll(testDb);
});
afterAll(async () => {
  await testDb.pool.end();
});

const WEDNESDAY_11 = new Date("2026-12-09T14:00:00Z");

async function catalogOf() {
  const rows = await db.select().from(products);
  return new Map(
    rows.map((row) => [
      row.id,
      { name: row.name, businessUnitId: row.businessUnitId, vatRate: row.vatRate },
    ]),
  );
}

async function header(locationId: string, over: Partial<SaleHeader> = {}): Promise<SaleHeader> {
  return {
    locationId,
    bookingId: await makeBooking(db, locationId),
    context: "booking",
    channel: "pos",
    customerId: null,
    organizationId: null,
    ...over,
  };
}

/** El 2x1 de la etapa 3 en "1 hora" y "2 horas", más unas medias. */
async function twoForOne() {
  const location = await makeLocation(db);
  const oneHour = await makeProduct(db, { name: "1 hora", basePrice: "10000.00" });
  const twoHours = await makeProduct(db, { name: "2 horas", basePrice: "18000.00" });
  const socks = await makeProduct(db, { name: "Medias", type: "resale", basePrice: "3500.00" });
  await makePromotion(db, [oneHour, twoHours], { name: "2x1 de semana" });
  const quote = await quoteCart(db, {
    lines: [
      { productId: twoHours, quantity: 2, useAt: WEDNESDAY_11 },
      { productId: oneHour, quantity: 1, useAt: WEDNESDAY_11 },
      { productId: socks, quantity: 1 },
    ],
    locationId: location,
    purchasedAt: WEDNESDAY_11,
    channel: "pos",
  });
  return { location, quote, lines: saleLinesFromQuote(quote, await catalogOf()) };
}

describe("createSale", () => {
  it("el 2x1: tres líneas con la foto, el descuento de la promo y los totales", async () => {
    const { location, lines } = await twoForOne();
    const sale = await withTransaction(
      async (tx) => createSale(tx, await header(location), lines),
      {
        db,
      },
    );
    const [row] = await db.select().from(sales).where(eq(sales.id, sale.id));
    expect(row).toMatchObject({
      kind: "sale",
      number: 1,
      listTotal: "49500.00",
      discountTotal: "18000.00",
      total: "31500.00",
      context: "booking",
      channel: "pos",
    });
    const items = await db.select().from(saleItems).where(eq(saleItems.saleId, sale.id));
    expect(items.map((i) => [i.productName, i.quantity, i.total]).sort()).toEqual([
      ["1 hora", 1, "10000.00"],
      ["2 horas", 2, "18000.00"],
      ["Medias", 1, "3500.00"],
    ]);
    const discounts = await db
      .select()
      .from(saleDiscounts)
      .where(eq(saleDiscounts.saleId, sale.id));
    expect(discounts).toEqual([
      expect.objectContaining({
        kind: "promotion",
        label: "2x1",
        amount: "18000.00",
        scope: "item",
      }),
    ]);
  });

  it("un combo «Salto + medias» guarda la línea del combo y dos hijas en cero", async () => {
    const location = await makeLocation(db);
    const jump = await makeProduct(db, { name: "Salto 1 hora" });
    const socks = await makeProduct(db, { name: "Medias", type: "resale" });
    const combo = await makeCombo(db, [jump, socks], {
      name: "Salto + medias",
      basePrice: "12000.00",
    });
    const quote = await quoteCart(db, {
      lines: [{ productId: combo, quantity: 1 }],
      locationId: location,
      purchasedAt: WEDNESDAY_11,
      channel: "pos",
    });
    const sale = await withTransaction(
      async (tx) =>
        createSale(tx, await header(location), saleLinesFromQuote(quote, await catalogOf())),
      { db },
    );
    const items = await db.select().from(saleItems).where(eq(saleItems.saleId, sale.id));
    const parent = items.find((i) => !i.parentItemId)!;
    expect(parent).toMatchObject({ productName: "Salto + medias", total: "12000.00" });
    expect(
      items
        .filter((i) => i.parentItemId === parent.id)
        .map((i) => [i.productName, i.total, i.priceSource])
        .sort(),
    ).toEqual([
      ["Medias", "0.00", "component"],
      ["Salto 1 hora", "0.00", "component"],
    ]);
    expect(sale.total).toBe("12000.00");
  });

  it("cortada a propósito no deja nada ni consume el número", async () => {
    const { location, lines } = await twoForOne();
    await expect(
      withTransaction(
        async (tx) => {
          await createSale(tx, await header(location), lines);
          throw new Error("corte a propósito");
        },
        { db },
      ),
    ).rejects.toThrow("corte a propósito");
    expect(await db.select().from(sales)).toHaveLength(0);
    expect(await db.select().from(saleItems)).toHaveLength(0);
    const sale = await withTransaction(
      async (tx) => createSale(tx, await header(location), lines),
      { db },
    );
    expect(sale.number).toBe(1);
  });

  it("dos ventas a la vez reciben números consecutivos distintos; las notas de crédito van aparte", async () => {
    const { location, lines } = await twoForOne();
    const results = await Promise.all(
      Array.from({ length: 6 }, () =>
        withTransaction(async (tx) => createSale(tx, await header(location), lines), { db }),
      ),
    );
    expect(results.map((r) => r.number).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6]);
    const credit = await withTransaction(
      (tx) => creditSale(tx, { saleId: results[0].id, reason: "Cancelada" }),
      { db },
    );
    expect(credit.number).toBe(1);
    const scopes = (await db.select().from(numberSequences))
      .map((r) => [r.scope, r.lastNumber])
      .sort();
    expect(scopes).toEqual([
      ["credit", 1],
      ["sale", 6],
    ]);
  });
});

describe("creditSale y rebillBooking", () => {
  it("la nota de crédito espeja la venta en negativo, deja saldo cero y no toca la venta; una sola vez", async () => {
    const { location, lines } = await twoForOne();
    const sale = await withTransaction(
      async (tx) => createSale(tx, await header(location), lines),
      { db },
    );
    const before = await db.select().from(sales).where(eq(sales.id, sale.id));
    const beforeItems = await db.select().from(saleItems).where(eq(saleItems.saleId, sale.id));
    const credit = await withTransaction(
      (tx) => creditSale(tx, { saleId: sale.id, reason: "Cancelada por el cliente" }),
      { db },
    );
    const [creditRow] = await db.select().from(sales).where(eq(sales.id, credit.id));
    expect(creditRow).toMatchObject({
      kind: "credit",
      creditsSaleId: sale.id,
      reason: "Cancelada por el cliente",
      listTotal: "-49500.00",
      discountTotal: "-18000.00",
      total: "-31500.00",
    });
    const creditItems = await db.select().from(saleItems).where(eq(saleItems.saleId, credit.id));
    expect(creditItems).toHaveLength(3);
    for (const item of creditItems) {
      const original = beforeItems.find((i) => i.id === item.creditsItemId)!;
      expect(item.quantity).toBe(original.quantity);
      expect(Number(item.total)).toBe(-Number(original.total));
    }
    const creditDiscounts = await db
      .select()
      .from(saleDiscounts)
      .where(eq(saleDiscounts.saleId, credit.id));
    expect(creditDiscounts.map((d) => d.amount)).toEqual(["-18000.00"]);
    // La venta no cambió.
    expect(await db.select().from(sales).where(eq(sales.id, sale.id))).toEqual(before);
    expect(await db.select().from(saleItems).where(eq(saleItems.saleId, sale.id))).toEqual(
      beforeItems,
    );
    // Saldo cero.
    const docs = await db.select().from(sales);
    expect(bookingBalance(docs, []).label).toBe("Sin cargo");
    // Una sola vez.
    await expect(
      withTransaction((tx) => creditSale(tx, { saleId: sale.id, reason: "Otra vez" }), { db }),
    ).rejects.toMatchObject({ code: "already_credited" });
  });

  it("rebillBooking acredita la venta vigente y crea una nueva", async () => {
    const { location, lines } = await twoForOne();
    const bookingId = await makeBooking(db, location);
    const head = await header(location, { bookingId });
    const first = await withTransaction((tx) => createSale(tx, head, lines), { db });
    const rebilled = await withTransaction(
      (tx) =>
        rebillBooking(tx, {
          bookingId,
          header: head,
          lines: lines.slice(0, 1),
          reason: "Reprogramada",
        }),
      { db },
    );
    expect(rebilled.credit).toMatchObject({ total: "-31500.00" });
    expect(rebilled.sale).toMatchObject({ number: 2, total: "18000.00" });
    expect((await currentSaleOf(db, bookingId))?.id).toBe(rebilled.sale.id);
    expect(first.id).not.toBe(rebilled.sale.id);
    const docs = await db.select().from(sales).where(eq(sales.bookingId, bookingId));
    expect(bookingBalance(docs, []).label).toBe("A cobrar $ 18.000");
  });
});

describe("fusión de fichas", () => {
  it("las ventas guardan el cliente tal como era y no se mueven al fusionar", async () => {
    const { location, lines } = await twoForOne();
    const survivor = await makeCustomer(db);
    const discarded = await makeCustomer(db);
    const sale = await withTransaction(
      async (tx) => createSale(tx, await header(location, { customerId: discarded }), lines),
      { db },
    );
    await withTransaction(
      (tx) =>
        mergeCustomers(tx, {
          survivorId: survivor,
          discardedId: discarded,
          actor: { type: "system" },
        }),
      { db },
    );
    const [row] = await db.select().from(sales).where(eq(sales.id, sale.id));
    expect(row.customerId).toBe(discarded);
  });
});
