import { describe, expect, it } from "vitest";
import type { QuoteResult } from "../pricing/quote";
import { bookingBalance } from "./balance";
import { saleLinesFromQuote } from "./snapshot";
import { documentTotals, negate } from "./totals";

// Ventas como libro contable (plan de la etapa 4, sección 4.4): foto del cálculo, totales y saldo.
const SALTO = "01M93MMHTAHKT4XHHPZK647ESK";
const TIENDA = "01M93MMHTAHKT4XHHPZK647EST";
const catalog = new Map([
  ["h1", { name: "1 hora", businessUnitId: SALTO, vatRate: "21" }],
  ["h2", { name: "2 horas", businessUnitId: SALTO, vatRate: "21" }],
  ["combo", { name: "Salto + medias", businessUnitId: SALTO, vatRate: "21" }],
  ["socks", { name: "Medias", businessUnitId: TIENDA, vatRate: "21" }],
]);

const line = (over: Partial<QuoteResult["lines"][number]>): QuoteResult["lines"][number] => ({
  productId: "h1",
  productName: "1 hora",
  variantId: null,
  variantName: null,
  quantity: 1,
  price: "10000.00",
  priceSource: "base",
  ruleName: null,
  unitSurcharge: "0.00",
  eventSurcharge: "0.00",
  unitPrice: "10000.00",
  components: [],
  discounts: [],
  total: "10000.00",
  ...over,
});

describe("saleLinesFromQuote", () => {
  it("el 2x1: la foto de cada línea, el descuento de la promo y la regla con su nombre", () => {
    const quote: QuoteResult = {
      lines: [
        line({
          productId: "h2",
          productName: "2 horas",
          quantity: 2,
          price: "18000.00",
          unitPrice: "18000.00",
          priceSource: "rule",
          ruleName: "Semana",
          discounts: [
            { promotionId: "p", label: "2x1", name: "2x1 de semana", amount: "18000.00" },
          ],
          total: "18000.00",
        }),
        line({}),
      ],
      listTotal: "46000.00",
      discountTotal: "18000.00",
      total: "28000.00",
    };
    const lines = saleLinesFromQuote(quote, catalog);
    expect(lines[0]).toMatchObject({
      productName: "2 horas",
      businessUnitId: SALTO,
      vatRate: "21",
      quantity: 2,
      unitListPrice: "18000.00",
      listTotal: "36000.00",
      discountTotal: "18000.00",
      total: "18000.00",
      priceSource: "rule",
      priceRuleName: "Semana",
    });
    expect(lines[0].discounts).toEqual([
      expect.objectContaining({
        kind: "promotion",
        promotionId: "p",
        label: "2x1",
        amount: "18000.00",
        scope: "item",
      }),
    ]);
    expect(lines[1]).toMatchObject({
      total: "10000.00",
      discountTotal: "0.00",
      priceSource: "base",
    });
    expect(documentTotals(lines)).toEqual({
      listTotal: "46000.00",
      discountTotal: "18000.00",
      total: "28000.00",
    });
  });

  it("un combo «Salto + medias»: la línea del combo y dos hijas en cero", () => {
    const quote: QuoteResult = {
      lines: [
        line({
          productId: "combo",
          productName: "Salto + medias",
          quantity: 2,
          price: "12000.00",
          unitPrice: "12000.00",
          total: "24000.00",
          components: [
            { productId: "h1", productVariantId: null, quantity: "2.000" },
            { productId: "socks", productVariantId: null, quantity: "2.000" },
          ],
        }),
      ],
      listTotal: "24000.00",
      discountTotal: "0.00",
      total: "24000.00",
    };
    const [combo] = saleLinesFromQuote(quote, catalog);
    expect(combo.total).toBe("24000.00");
    expect(combo.children).toEqual([
      expect.objectContaining({
        productName: "1 hora",
        quantity: 2,
        total: "0.00",
        priceSource: "component",
      }),
      expect.objectContaining({
        productName: "Medias",
        businessUnitId: TIENDA,
        quantity: 2,
        total: "0.00",
      }),
    ]);
    // Las hijas no suman al documento.
    expect(
      documentTotals([combo, ...combo.children.map((c) => ({ ...c, parent: true }))]).total,
    ).toBe("24000.00");
  });

  it("un recargo por evento entra en la lista de la línea", () => {
    const [result] = saleLinesFromQuote(
      {
        lines: [line({ eventSurcharge: "4000.00", total: "14000.00" })],
        listTotal: "14000.00",
        discountTotal: "0.00",
        total: "14000.00",
      },
      catalog,
    );
    expect(result).toMatchObject({ listTotal: "14000.00", total: "14000.00" });
  });

  it("el importe negativo de una nota de crédito", () => {
    expect(negate("20000.00")).toBe("-20000.00");
    expect(negate("0.00")).toBe("0.00");
  });
});

describe("bookingBalance: los cuatro ejemplos de 4.4", () => {
  it("recepción $20.000 cancelada sin pagar: venta y nota de crédito; saldo $0, sin cargo", () => {
    expect(bookingBalance([{ total: "20000.00" }, { total: "-20000.00" }], [])).toMatchObject({
      balance: "0.00",
      state: "no_charge",
      label: "Sin cargo",
    });
  });

  it("pagada en la web y cancelada: a devolver $20.000", () => {
    expect(
      bookingBalance([{ total: "20000.00" }, { total: "-20000.00" }], [{ amount: "20000.00" }]),
    ).toMatchObject({ balance: "-20000.00", state: "to_refund", label: "A devolver $ 20.000" });
  });

  it("reprogramada sin pagar de 2x1 ($10.000) a sin promo ($20.000): a cobrar $20.000", () => {
    expect(
      bookingBalance([{ total: "10000.00" }, { total: "-10000.00" }, { total: "20000.00" }], []),
    ).toMatchObject({ state: "to_collect", label: "A cobrar $ 20.000" });
  });

  it("pagada a $10.000 y reprogramada por recepción a $20.000: a cobrar $10.000", () => {
    expect(
      bookingBalance(
        [{ total: "10000.00" }, { total: "-10000.00" }, { total: "20000.00" }],
        [{ amount: "10000.00" }],
      ),
    ).toMatchObject({ state: "to_collect", label: "A cobrar $ 10.000" });
  });

  it("pagada justo: «Pagada»", () => {
    expect(bookingBalance([{ total: "20000.00" }], [{ amount: "20000.00" }]).label).toBe("Pagada");
  });
});
