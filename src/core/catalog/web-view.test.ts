import { describe, expect, it } from "vitest";
import type { PriceRuleData } from "../pricing/price";
import { fromPrice, productCard, promotionCard, type WebProductData } from "./web-view";

const rule = (over: Partial<PriceRuleData> & { id: string; price: string }): PriceRuleData => ({
  name: over.id,
  locationId: null,
  productVariantId: null,
  weekdays: "1234567",
  timeFrom: null,
  timeTo: null,
  dateFrom: null,
  dateTo: null,
  holidayMode: "as_weekday",
  position: 1,
  ...over,
});

// El ejemplo de 4.2: base $20.000, reglas para todos los días menos el domingo.
const cumple: WebProductData = {
  name: "Cumple Jump",
  shortDescription: "Dos horas de salto y merienda",
  basePrice: "20000",
  image: null,
  variants: [
    { id: "abierta", name: "Sala abierta", price: null },
    { id: "cerrada", name: "Sala cerrada", price: null },
  ],
  rules: [
    rule({
      id: "r1",
      name: "Sábados y feriados",
      productVariantId: "cerrada",
      weekdays: "6",
      holidayMode: "include",
      price: "32000",
      position: 1,
    }),
    rule({
      id: "r2",
      name: "Sábados y feriados",
      weekdays: "6",
      holidayMode: "include",
      price: "28000",
      position: 2,
    }),
    rule({ id: "r3", name: "Viernes", weekdays: "5", price: "25000", position: 3 }),
    rule({
      id: "r4",
      name: "Lunes a jueves",
      weekdays: "1234",
      holidayMode: "exclude",
      price: "22000",
      position: 4,
    }),
  ],
};
const options = {
  today: "2026-12-09",
  holidays: new Map<string, string>(),
  hours: { start: 600, end: 1200 },
};

describe("«Desde»", () => {
  it("el menor entre el base, las variantes activas y las reglas vigentes: «Desde $ 20.000»", () => {
    expect(productCard(cumple, { ...options, mode: "from" }).priceText).toBe("Desde $ 20.000");
    const noBase = { ...cumple, basePrice: "30000" };
    expect(fromPrice(noBase, options.today)).toEqual({ amount: "22000.00", from: true });
  });

  it("si todos son iguales, «$X»; una regla que ya terminó no cuenta", () => {
    expect(
      productCard({ ...cumple, rules: [], variants: [] }, { ...options, mode: "from" }).priceText,
    ).toBe("$ 20.000");
    const ended = [rule({ id: "vieja", price: "5000", dateTo: "2026-12-01" })];
    expect(fromPrice({ ...cumple, rules: ended, variants: [] }, options.today)).toEqual({
      amount: "20000.00",
      from: false,
    });
  });
});

describe("«Detalle»", () => {
  it("una fila por regla, agrupadas por modalidad, y el base porque el domingo se cobra", () => {
    const card = productCard(cumple, { ...options, mode: "detail" });
    expect(card.detail).toEqual([
      { modality: "Sala cerrada", rows: [{ label: "Sábados y feriados", price: "$ 32.000" }] },
      {
        modality: null,
        rows: [
          { label: "Sábados y feriados", price: "$ 28.000" },
          { label: "Viernes", price: "$ 25.000" },
          { label: "Lunes a jueves", price: "$ 22.000" },
        ],
      },
    ]);
    expect(card.otherText).toBe("Otros días y horarios: $ 20.000");
  });

  it("sin el precio base en el mapa de la semana, no se nombra", () => {
    const always = {
      ...cumple,
      rules: [
        ...cumple.rules,
        rule({ id: "dom", name: "Domingos", weekdays: "7", price: "26000", position: 5 }),
      ],
    };
    expect(productCard(always, { ...options, mode: "detail" }).otherText).toBeNull();
  });

  it("solo datos públicos: nada de códigos, IVA, canales, orden ni identificadores", () => {
    const card = productCard(cumple, { ...options, mode: "detail" });
    expect(Object.keys(card).sort()).toEqual([
      "detail",
      "image",
      "name",
      "otherText",
      "priceText",
      "shortDescription",
    ]);
    expect(JSON.stringify(card)).not.toMatch(
      /"r[1-4]"|"cerrada"|"abierta"|position|vat|sku|ruleId/,
    );
  });
});

describe("tarjeta de una promoción", () => {
  it("etiqueta, nombre, descripción, imagen y cuándo vale", () => {
    expect(
      promotionCard({
        label: "2x1",
        name: "2x1 de semana",
        publicDescription: "Para saltar de a dos",
        image: null,
        window: {
          weekdays: "12345",
          timeFrom: "10:00",
          timeTo: "15:00",
          dateFrom: null,
          dateTo: null,
          holidayMode: "as_weekday",
        },
      }),
    ).toEqual({
      label: "2x1",
      name: "2x1 de semana",
      description: "Para saltar de a dos",
      image: null,
      windowText: "Lunes a viernes · de 10 a 15",
    });
  });
});
