import { describe, expect, it } from "vitest";
import type { BundleGroupData } from "./bundles";
import type { PromotionData } from "./promotions";
import { quote, QuoteError, type QuoteInput, type QuoteProduct } from "./quote";

const TZ = "America/Argentina/Buenos_Aires";
const SAT_15 = new Date("2026-12-12T15:00:00-03:00");

const product = (over: Partial<QuoteProduct> & { id: string }): QuoteProduct => ({
  name: over.id,
  type: "resale",
  basePrice: "1000",
  sellWeb: true,
  sellPos: true,
  archived: false,
  ...over,
});

const cumpleGroups: BundleGroupData[] = [
  {
    id: "comida",
    name: "Comida",
    minChoices: 1,
    maxChoices: 1,
    options: [
      {
        id: "pizza",
        productId: "pizza",
        productVariantId: null,
        quantity: "1.000",
        quantityBasis: "per_person",
        surcharge: "0.00",
        isDefault: true,
      },
      {
        id: "hamburguesa",
        productId: "hamburguesa",
        productVariantId: null,
        quantity: "1.000",
        quantityBasis: "per_person",
        surcharge: "1500.00",
        isDefault: false,
      },
    ],
  },
  {
    id: "extras",
    name: "Extras",
    minChoices: 0,
    maxChoices: 2,
    options: [
      {
        id: "extension",
        productId: "extension",
        productVariantId: null,
        quantity: "1.000",
        quantityBasis: "per_event",
        surcharge: "40000.00",
        isDefault: false,
      },
    ],
  },
];

const tenOff: PromotionData = {
  id: "10",
  name: "10 % en cumples",
  label: "10 % menos",
  type: "percent",
  buyQuantity: null,
  payQuantity: null,
  percent: "10.00",
  amount: null,
  minQuantity: null,
  channelWeb: true,
  channelPos: true,
  window: {
    weekdays: "1234567",
    timeFrom: null,
    timeTo: null,
    dateFrom: null,
    dateTo: null,
    holidayMode: "as_weekday",
  },
  saleStartsAt: null,
  saleEndsAt: null,
  combinable: false,
  isActive: true,
  locationId: null,
  position: 1,
  productIds: ["cumple"],
};

function input(over: Partial<QuoteInput> = {}): QuoteInput {
  return {
    lines: [],
    locationId: "sede",
    purchasedAt: new Date("2026-12-01T12:00:00-03:00"),
    channel: "pos",
    products: new Map([
      [
        "cumple",
        product({ id: "cumple", name: "Cumple Jump", type: "event_package", basePrice: "20000" }),
      ],
      ["medias", product({ id: "medias", name: "Medias", basePrice: "3500", sellWeb: false })],
    ]),
    variants: new Map([
      [
        "talle-m",
        {
          id: "talle-m",
          productId: "medias",
          name: "M",
          price: "4000",
          isActive: false,
          archived: false,
        },
      ],
      [
        "talle-s",
        {
          id: "talle-s",
          productId: "medias",
          name: "S",
          price: null,
          isActive: true,
          archived: false,
        },
      ],
    ]),
    groups: new Map([["cumple", cumpleGroups]]),
    rules: new Map([
      [
        "cumple",
        [
          {
            id: "sab",
            name: "Sábados",
            locationId: null,
            productVariantId: null,
            weekdays: "6",
            timeFrom: null,
            timeTo: null,
            dateFrom: null,
            dateTo: null,
            holidayMode: "as_weekday",
            price: "28000",
            position: 1,
          },
        ],
      ],
    ]),
    promotions: [],
    holidays: new Set(),
    timeZone: TZ,
    ...over,
  };
}

describe("quote", () => {
  it("paquete con recargo por persona y extra por evento: 15 invitados, hamburguesa y extensión", () => {
    const result = quote(
      input({
        lines: [
          {
            productId: "cumple",
            persons: 15,
            useAt: SAT_15,
            selections: { comida: ["hamburguesa"], extras: ["extension"] },
          },
        ],
      }),
    );
    const [line] = result.lines;
    expect(line).toMatchObject({
      quantity: 15,
      price: "28000.00",
      priceSource: "rule",
      ruleName: "Sábados",
      unitSurcharge: "1500.00",
      eventSurcharge: "40000.00",
      unitPrice: "29500.00",
      total: "482500.00",
    });
    expect(line.components.map((c) => [c.productId, c.quantity])).toEqual([
      ["hamburguesa", "15.000"],
      ["extension", "1.000"],
    ]);
    expect(result).toMatchObject({
      listTotal: "482500.00",
      discountTotal: "0.00",
      total: "482500.00",
    });
  });

  it("el extra por evento no recibe promociones: el 10 % se calcula solo sobre las personas", () => {
    const result = quote(
      input({
        promotions: [tenOff],
        lines: [
          {
            productId: "cumple",
            persons: 10,
            useAt: SAT_15,
            selections: { comida: ["pizza"], extras: ["extension"] },
          },
        ],
      }),
    );
    // 10 × 28.000 = 280.000 → 10 % = 28.000; la extensión de 40.000 entera.
    expect(result.discountTotal).toBe("28000.00");
    expect(result.total).toBe("292000.00");
  });

  it("errores claros: canal, variante apagada o ajena, opción inválida, cantidad y producto archivado", () => {
    const fails =
      (lines: QuoteInput["lines"], over: Partial<QuoteInput> = {}) =>
      () =>
        quote(input({ lines, ...over }));
    expect(fails([{ productId: "medias" }], { channel: "web" })).toThrow(
      "«Medias»: no se vende por la web.",
    );
    expect(fails([{ productId: "medias", variantId: "talle-m" }])).toThrow(/no está a la venta/);
    expect(fails([{ productId: "cumple", persons: 10, variantId: "talle-s" }])).toThrow(
      /no es de «Cumple Jump»/,
    );
    expect(
      fails([{ productId: "cumple", persons: 10, selections: { comida: ["extension"] } }]),
    ).toThrow(QuoteError);
    expect(fails([{ productId: "cumple" }])).toThrow(/invitados/);
    expect(fails([{ productId: "medias", quantity: 0 }])).toThrow(/de 1 a 500/);
    expect(fails([{ productId: "nada" }])).toThrow(/no existe/);
    const archived = new Map([
      ["medias", product({ id: "medias", name: "Medias", archived: true })],
    ]);
    expect(fails([{ productId: "medias" }], { products: archived })).toThrow(/ya no se vende/);
  });

  it("más de 1.000 unidades en la compra", () => {
    const lines = Array.from({ length: 3 }, () => ({
      productId: "medias",
      quantity: 400,
      variantId: "talle-s",
    }));
    expect(() => quote(input({ lines }))).toThrow(/hasta 1000 unidades/);
  });

  it("un producto con variante sin precio propio usa el base; sin hora de uso cuenta la compra", () => {
    const result = quote(
      input({ lines: [{ productId: "medias", quantity: 2, variantId: "talle-s" }] }),
    );
    expect(result.lines[0]).toMatchObject({
      price: "3500.00",
      priceSource: "base",
      total: "7000.00",
    });
  });
});
