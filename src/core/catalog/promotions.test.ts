import { describe, expect, it } from "vitest";
import {
  describePromotionWindows,
  describeSaleWindow,
  promotionInputSchema,
  promotionLabel,
  promotionStatus,
} from "./promotions";

const TZ = "America/Argentina/Buenos_Aires";
const base = { name: "2x1 de semana", weekdays: "12345" };
const parse = (over: Record<string, unknown>) =>
  promotionInputSchema.safeParse({ ...base, ...over });

describe("validación por tipo", () => {
  it("lleva N, paga M: 2 ≤ N ≤ 50 y 1 ≤ M < N; un 3x5 no se guarda", () => {
    expect(parse({ type: "n_for_m", buyQuantity: 2, payQuantity: 1 }).success).toBe(true);
    expect(parse({ type: "n_for_m", buyQuantity: 10, payQuantity: 8 }).success).toBe(true);
    expect(parse({ type: "n_for_m", buyQuantity: 3, payQuantity: 5 }).success).toBe(false);
    expect(parse({ type: "n_for_m", buyQuantity: 2, payQuantity: 2 }).success).toBe(false);
    expect(parse({ type: "n_for_m", buyQuantity: 1, payQuantity: 0 }).success).toBe(false);
    expect(parse({ type: "n_for_m", buyQuantity: 51, payQuantity: 1 }).success).toBe(false);
    expect(parse({ type: "n_for_m", buyQuantity: 2, payQuantity: 1, percent: "10" }).success).toBe(
      false,
    );
    expect(parse({ type: "n_for_m", buyQuantity: 2, payQuantity: 1, minQuantity: 4 }).success).toBe(
      false,
    );
  });

  it("porcentaje de 0,01 a 100; monto y precio fijo de 0,01 a 99.999.999,99", () => {
    expect(parse({ type: "percent", percent: "20" }).data).toMatchObject({
      percent: "20.00",
      amount: null,
    });
    expect(parse({ type: "percent", percent: "100" }).success).toBe(true);
    expect(parse({ type: "percent", percent: "0" }).success).toBe(false);
    expect(parse({ type: "percent", percent: "100.01" }).success).toBe(false);
    expect(parse({ type: "percent", percent: "abc" }).success).toBe(false);
    expect(parse({ type: "amount", amount: "2000" }).data).toMatchObject({
      amount: "2000.00",
      percent: null,
    });
    expect(parse({ type: "fixed_price", amount: "9900" }).success).toBe(true);
    expect(parse({ type: "fixed_price", amount: "0" }).success).toBe(false);
    expect(parse({ type: "amount", amount: "100000000" }).success).toBe(false);
    expect(parse({ type: "amount", amount: "1.001" }).success).toBe(false);
    expect(parse({ type: "percent", percent: "10", buyQuantity: 2 }).success).toBe(false);
  });

  it("mínimo de 2 a 500, solo en porcentaje, monto y precio fijo", () => {
    expect(parse({ type: "percent", percent: "10", minQuantity: 10 }).success).toBe(true);
    expect(parse({ type: "percent", percent: "10", minQuantity: 1 }).success).toBe(false);
    expect(parse({ type: "percent", percent: "10", minQuantity: 501 }).success).toBe(false);
  });

  it("la ventana de venta: el fin después del inicio; y la ventana de uso como en las reglas", () => {
    expect(
      parse({
        type: "percent",
        percent: "10",
        saleStartsAt: "2026-12-01T00:00",
        saleEndsAt: "2027-01-01T00:00",
      }).success,
    ).toBe(true);
    expect(
      parse({
        type: "percent",
        percent: "10",
        saleStartsAt: "2026-12-31T00:00",
        saleEndsAt: "2026-12-01T00:00",
      }).success,
    ).toBe(false);
    expect(parse({ type: "percent", percent: "10", saleStartsAt: "mañana" }).success).toBe(false);
    expect(parse({ type: "percent", percent: "10", weekdays: "" }).success).toBe(false);
    expect(
      parse({ type: "percent", percent: "10", timeFrom: "15:00", timeTo: "10:00" }).success,
    ).toBe(false);
  });
});

describe("estado", () => {
  const promo = {
    isActive: true,
    saleStartsAt: new Date("2026-12-01T03:00:00Z"),
    saleEndsAt: new Date("2027-01-01T03:00:00Z"),
    useDateFrom: null,
    useDateTo: null,
  };
  const at = (iso: string) => new Date(iso);

  it("pausada, programada, activa y vencida según la ventana de venta", () => {
    expect(promotionStatus({ ...promo, isActive: false }, at("2026-12-10T12:00:00Z"), TZ)).toBe(
      "paused",
    );
    expect(promotionStatus(promo, at("2026-11-30T12:00:00Z"), TZ)).toBe("scheduled");
    expect(promotionStatus(promo, at("2026-12-01T03:00:00Z"), TZ)).toBe("active");
    expect(promotionStatus(promo, at("2027-01-01T02:59:59Z"), TZ)).toBe("active");
    expect(promotionStatus(promo, at("2027-01-01T03:00:00Z"), TZ)).toBe("expired");
  });

  it("sin ventana de venta, programada hasta la primera fecha de uso; vencida después de la última", () => {
    const byUse = {
      ...promo,
      saleStartsAt: null,
      saleEndsAt: null,
      useDateFrom: "2026-12-20",
      useDateTo: "2026-12-31",
    };
    expect(promotionStatus(byUse, at("2026-12-19T12:00:00Z"), TZ)).toBe("scheduled");
    expect(promotionStatus(byUse, at("2026-12-20T12:00:00Z"), TZ)).toBe("active");
    expect(promotionStatus(byUse, at("2027-01-01T12:00:00Z"), TZ)).toBe("expired");
  });
});

describe("etiqueta y ventanas en palabras", () => {
  const none = { buyQuantity: null, payQuantity: null, percent: null, amount: null };
  it("etiquetas", () => {
    expect(promotionLabel({ ...none, type: "n_for_m", buyQuantity: 2, payQuantity: 1 })).toBe(
      "2x1",
    );
    expect(promotionLabel({ ...none, type: "n_for_m", buyQuantity: 10, payQuantity: 8 })).toBe(
      "10x8",
    );
    expect(promotionLabel({ ...none, type: "percent", percent: "20.00" })).toBe("20 % menos");
    expect(promotionLabel({ ...none, type: "percent", percent: "12.50" })).toBe("12,5 % menos");
    expect(promotionLabel({ ...none, type: "amount", amount: "2000.00" })).toBe("$ 2.000 menos");
    expect(promotionLabel({ ...none, type: "fixed_price", amount: "9900.00" })).toBe("A $ 9.900");
  });

  it("las dos ventanas en una línea", () => {
    const sale = { saleStartsAt: null, saleEndsAt: new Date("2027-01-01T02:59:00Z") };
    expect(describeSaleWindow(sale, TZ)).toBe("A la venta hasta el 31/12");
    expect(
      describePromotionWindows(
        {
          weekdays: "12345",
          timeFrom: "10:00",
          timeTo: "15:00",
          dateFrom: null,
          dateTo: null,
          holidayMode: "as_weekday",
          ...sale,
        },
        TZ,
      ),
    ).toBe("Vale lunes a viernes · de 10 a 15 · A la venta hasta el 31/12");
  });
});
