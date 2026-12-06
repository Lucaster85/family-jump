import { describe, expect, it } from "vitest";
import { applyManualDiscounts, manualDiscountSchema, type ManualDiscountInput } from "./discounts";

// Descuentos manuales (plan de la etapa 4, sección 4.5).
let n = 0;
const run = (lines: string[], discounts: Partial<ManualDiscountInput>[]) =>
  applyManualDiscounts({
    lines: lines.map((total) => ({ total })),
    discounts: discounts.map((d) => ({
      scope: "sale",
      lineIndex: null,
      kind: "percent",
      value: "10",
      reason: "Cliente frecuente",
      ...d,
    })) as ManualDiscountInput[],
    authorizedBy: "staff",
    newGroupId: () => `g${++n}`,
  });

describe("applyManualDiscounts: los ejemplos de 4.5", () => {
  it("3 entradas de $10.000 con 3x2 (quedan $20.000): 10 % por reserva = $2.000, $1.000 en cada una que se paga", () => {
    const result = run(
      ["10000.00", "10000.00", "0.00"],
      [{ scope: "sale", kind: "percent", value: "10" }],
    );
    expect(result.manual.map((m) => [m.lineIndex, m.amount, m.scope])).toEqual([
      [0, "1000.00", "sale"],
      [1, "1000.00", "sale"],
    ]);
    expect(result.manual[0].discountGroup).toBe(result.manual[1].discountGroup);
    expect(result.total).toBe("18000.00");
    expect(result.effectivePercents).toEqual([10]);
    expect(result.amounts).toEqual(["2000.00"]);
  });

  it("15 % es un porcentaje efectivo de 15 (recepción, tope 10, necesita autorización)", () => {
    expect(run(["20000.00"], [{ value: "15" }]).effectivePercents).toEqual([15]);
  });

  it("un monto de $5.000 sobre una entrada de $10.000 es 50 %", () => {
    const result = run(
      ["10000.00"],
      [{ scope: "item", lineIndex: 0, kind: "amount", value: "5000" }],
    );
    expect(result).toMatchObject({ total: "5000.00", effectivePercents: [50] });
    expect(result.manual[0]).toMatchObject({
      scope: "item",
      discountGroup: null,
      amount: "5000.00",
    });
  });
});

describe("applyManualDiscounts: reparto y reglas", () => {
  it("reparte en proporción y deja la diferencia de redondeo en la última línea", () => {
    const result = run(["100.00", "100.00", "100.00"], [{ kind: "amount", value: "100" }]);
    expect(result.manual.map((m) => m.amount)).toEqual(["33.33", "33.33", "33.34"]);
    expect(result.total).toBe("200.00");
  });

  it("uno por ítem y uno por reserva se suman (primero el de ítem)", () => {
    const result = run(
      ["10000.00", "10000.00"],
      [
        { scope: "item", lineIndex: 0, kind: "amount", value: "2000" },
        { scope: "sale", kind: "percent", value: "10" },
      ],
    );
    expect(result.lineTotals).toEqual(["7200.00", "9000.00"]);
    expect(result.effectivePercents).toEqual([20, 10]);
  });

  it("un monto mayor que lo que queda no; dos a toda la reserva no; una línea en cero no", () => {
    expect(() => run(["1000.00"], [{ kind: "amount", value: "1500" }])).toThrow("no puede superar");
    expect(() => run(["1000.00"], [{}, {}])).toThrow("un solo descuento a toda la reserva");
    expect(() => run(["0.00"], [{ scope: "item", lineIndex: 0 }])).toThrow("ya está en cero");
    expect(() => run(["1000.00"], [{ scope: "item", lineIndex: 3 }])).toThrow(
      "no es de esta reserva",
    );
  });

  it("100 % deja el total en cero, nunca negativo", () => {
    expect(run(["999.99"], [{ value: "100" }]).total).toBe("0.00");
  });
});

describe("validación", () => {
  it("porcentaje de 0,01 a 100, monto mayor que cero, motivo obligatorio y la línea en uno por ítem", () => {
    const base = { scope: "sale", kind: "percent", value: "10", reason: "x" };
    expect(manualDiscountSchema.safeParse(base).success).toBe(true);
    expect(manualDiscountSchema.parse({ ...base, value: "12,5" }).value).toBe("12.5");
    for (const bad of [
      { ...base, value: "0" },
      { ...base, value: "101" },
      { ...base, kind: "amount", value: "0" },
      { ...base, reason: " " },
      { ...base, scope: "item" },
    ])
      expect(manualDiscountSchema.safeParse(bad).success).toBe(false);
  });
});
