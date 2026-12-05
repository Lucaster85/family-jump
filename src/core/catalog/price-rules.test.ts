import { describe, expect, it } from "vitest";
import { describeRule, priceRuleInputSchema } from "./price-rules";

const window = {
  weekdays: "6",
  timeFrom: "10:00",
  timeTo: "14:00",
  dateFrom: "2027-01-01",
  dateTo: null,
  holidayMode: "include" as const,
};

describe("describeRule", () => {
  it("días, modalidad, horas y fechas", () => {
    expect(describeRule(window, { variantName: "Sala cerrada" })).toBe(
      "Sábados y feriados · Sala cerrada · de 10 a 14 · desde el 01/01/2027",
    );
  });

  it("con más de una sede activa suma la sede (o «Todas las sedes»)", () => {
    expect(describeRule(window, { locationName: "Sede Centro", showLocation: true })).toBe(
      "Sábados y feriados · de 10 a 14 · desde el 01/01/2027 · Sede Centro",
    );
    expect(describeRule(window, { showLocation: true })).toMatch(/· Todas las sedes$/);
    expect(describeRule(window, { locationName: "Sede Centro" })).not.toMatch(/Sede/);
  });
});

describe("entrada de una regla", () => {
  it("nombre, precio y ventana válidos", () => {
    expect(
      priceRuleInputSchema.parse({ name: " Viernes ", price: "25000", weekdays: "5" }),
    ).toMatchObject({
      name: "Viernes",
      price: "25000.00",
      weekdays: "5",
      locationId: null,
      productVariantId: null,
      timeFrom: null,
      holidayMode: "as_weekday",
    });
    expect(priceRuleInputSchema.safeParse({ name: "", price: "1", weekdays: "5" }).success).toBe(
      false,
    );
    expect(priceRuleInputSchema.safeParse({ name: "X", price: "-1", weekdays: "5" }).success).toBe(
      false,
    );
    expect(priceRuleInputSchema.safeParse({ name: "X", price: "1", weekdays: "" }).success).toBe(
      false,
    );
  });
});
