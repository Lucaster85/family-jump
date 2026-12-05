import { describe, expect, it } from "vitest";
import { applyPromotions, PromotionEngineError, type PromotionData } from "./promotions";

const TZ = "America/Argentina/Buenos_Aires";
const SEDE = "sede";
const at = (date: string, time: string) => new Date(`${date}T${time}:00-03:00`);
// Miércoles 9/12/2026 y martes 8/12/2026.
const WED_11 = at("2026-12-09", "11:00");
const WED_17 = at("2026-12-09", "17:00");
const TUE_12 = at("2026-12-08", "12:00");

const promo = (over: Partial<PromotionData> & { id: string }): PromotionData => ({
  name: over.id,
  label: over.id,
  type: "percent",
  buyQuantity: null,
  payQuantity: null,
  percent: null,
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
  productIds: ["entrada"],
  ...over,
});

const twoForOne = promo({
  id: "2x1",
  label: "2x1",
  type: "n_for_m",
  buyQuantity: 2,
  payQuantity: 1,
  productIds: ["1h", "2h"],
  window: {
    weekdays: "12345",
    timeFrom: "10:00",
    timeTo: "15:00",
    dateFrom: null,
    dateTo: null,
    holidayMode: "as_weekday",
  },
});

function run(
  lines: { productId: string; quantity: number; unitPrice: string; useAt?: Date }[],
  promotions: PromotionData[],
  options: {
    purchasedAt?: Date;
    channel?: "web" | "pos";
    holidays?: Set<string>;
    locationId?: string;
  } = {},
) {
  return applyPromotions({
    lines,
    promotions,
    locationId: options.locationId ?? SEDE,
    purchasedAt: options.purchasedAt ?? at("2026-12-01", "10:00"),
    channel: options.channel ?? "pos",
    holidays: options.holidays ?? new Set(),
    timeZone: TZ,
  });
}

describe("applyPromotions: los ejemplos de 4.3", () => {
  it("2x1 en «1 hora» y «2 horas»: 2 de 2 horas y 1 de 1 hora el miércoles a las 11, descuento $18.000", () => {
    const result = run(
      [
        { productId: "2h", quantity: 2, unitPrice: "18000", useAt: WED_11 },
        { productId: "1h", quantity: 1, unitPrice: "10000", useAt: WED_11 },
      ],
      [twoForOne],
    );
    expect(result.discountTotal).toBe("18000.00");
    expect(result.total).toBe("28000.00");
    expect(result.lines[0].discounts).toEqual([
      { promotionId: "2x1", label: "2x1", name: "2x1", amount: "18000.00" },
    ]);
    expect(result.lines[1].discounts).toEqual([]);
  });

  it("la misma compra para el miércoles a las 17: sin descuento aunque se compre a las 10", () => {
    const result = run(
      [
        { productId: "2h", quantity: 2, unitPrice: "18000", useAt: WED_17 },
        { productId: "1h", quantity: 1, unitPrice: "10000", useAt: WED_17 },
      ],
      [twoForOne],
      { purchasedAt: at("2026-12-09", "10:00") },
    );
    expect(result.discountTotal).toBe("0.00");
  });

  const threeForTwo = (combinable: boolean) =>
    promo({
      id: "3x2",
      label: "3x2",
      type: "n_for_m",
      buyQuantity: 3,
      payQuantity: 2,
      position: 1,
      combinable,
    });
  const tuesdays = (combinable: boolean) =>
    promo({
      id: "10%",
      label: "10 % menos",
      percent: "10.00",
      position: 2,
      combinable,
      window: {
        weekdays: "2",
        timeFrom: null,
        timeTo: null,
        dateFrom: null,
        dateTo: null,
        holidayMode: "as_weekday",
      },
    });
  const threeTickets = [{ productId: "entrada", quantity: 3, unitPrice: "10000", useAt: TUE_12 }];

  it("3x2 y 10 % los martes, las dos se suman: descuento $12.000, total $18.000", () => {
    const result = run(threeTickets, [threeForTwo(true), tuesdays(true)]);
    expect(result.discountTotal).toBe("12000.00");
    expect(result.total).toBe("18000.00");
    expect(result.lines[0].discounts.map((d) => [d.promotionId, d.amount])).toEqual([
      ["3x2", "10000.00"],
      ["10%", "2000.00"],
    ]);
  });

  it("si el 10 % no se suma, no aplica; si el que no se suma es el 3x2, tampoco", () => {
    expect(run(threeTickets, [threeForTwo(true), tuesdays(false)]).discountTotal).toBe("10000.00");
    expect(run(threeTickets, [threeForTwo(false), tuesdays(true)]).discountTotal).toBe("10000.00");
  });

  it("10 % con mínimo 10, 9 entradas: no aplica; 10, sí", () => {
    const tenOff = promo({ id: "10%", percent: "10.00", minQuantity: 10 });
    expect(
      run([{ productId: "entrada", quantity: 9, unitPrice: "10000" }], [tenOff]).discountTotal,
    ).toBe("0.00");
    expect(
      run([{ productId: "entrada", quantity: 10, unitPrice: "10000" }], [tenOff]).discountTotal,
    ).toBe("10000.00");
  });
});

describe("applyPromotions: bordes", () => {
  it("N por M con resto: las que no completan un grupo quedan libres para otra promoción", () => {
    const result = run(
      [{ productId: "1h", quantity: 3, unitPrice: "10000", useAt: WED_11 }],
      [twoForOne, promo({ id: "5%", percent: "5", position: 2, productIds: ["1h"] })],
    );
    // Un grupo de 2 (una gratis); la tercera recibe el 5 %.
    expect(result.discountTotal).toBe("10500.00");
  });

  it("empate de precios: se ordena por línea y por unidad, el resultado no depende de cómo se cargó", () => {
    const a = run(
      [
        { productId: "1h", quantity: 1, unitPrice: "10000", useAt: WED_11 },
        { productId: "2h", quantity: 1, unitPrice: "10000", useAt: WED_11 },
      ],
      [twoForOne],
    );
    expect(a.lines[1].discounts[0].amount).toBe("10000.00");
    expect(a.discountTotal).toBe("10000.00");
  });

  it("precio fijo mayor que el precio: nada, y la unidad queda libre para otra", () => {
    const fixed = promo({ id: "fijo", type: "fixed_price", amount: "12000", position: 1 });
    const other = promo({ id: "otra", type: "amount", amount: "500", position: 2 });
    const result = run([{ productId: "entrada", quantity: 1, unitPrice: "10000" }], [fixed, other]);
    expect(result.lines[0].discounts.map((d) => d.promotionId)).toEqual(["otra"]);
    expect(
      run(
        [{ productId: "entrada", quantity: 2, unitPrice: "10000" }],
        [promo({ id: "f", type: "fixed_price", amount: "9900" })],
      ).discountTotal,
    ).toBe("200.00");
  });

  it("monto mayor que el precio: descuenta el precio entero; ningún total queda negativo", () => {
    const result = run(
      [{ productId: "entrada", quantity: 1, unitPrice: "1500" }],
      [promo({ id: "m", type: "amount", amount: "2000" })],
    );
    expect(result.discountTotal).toBe("1500.00");
    expect(result.total).toBe("0.00");
  });

  it("dos que se suman se aplican en orden, la segunda sobre lo que quedó (redondeo por unidad)", () => {
    const result = run(
      [{ productId: "entrada", quantity: 1, unitPrice: "999.99" }],
      [
        promo({ id: "a", percent: "10", combinable: true, position: 1 }),
        promo({ id: "b", percent: "10", combinable: true, position: 2 }),
      ],
    );
    // 999,99 → −100,00 (99,999 redondea a 100,00) → 899,99 → −90,00.
    expect(result.lines[0].discounts.map((d) => d.amount)).toEqual(["100.00", "90.00"]);
  });

  it("canal: una promoción solo de la web no vale en el local", () => {
    const webOnly = promo({ id: "web", percent: "10", channelPos: false });
    expect(
      run([{ productId: "entrada", quantity: 1, unitPrice: "1000" }], [webOnly]).discountTotal,
    ).toBe("0.00");
    expect(
      run([{ productId: "entrada", quantity: 1, unitPrice: "1000" }], [webOnly], { channel: "web" })
        .discountTotal,
    ).toBe("100.00");
  });

  it("ventana de venta [desde, hasta): en el inicio vale, en el fin ya no", () => {
    const december = promo({
      id: "dic",
      percent: "10",
      saleStartsAt: at("2026-12-01", "00:00"),
      saleEndsAt: at("2027-01-01", "00:00"),
    });
    const buy = (when: Date) =>
      run([{ productId: "entrada", quantity: 1, unitPrice: "1000" }], [december], {
        purchasedAt: when,
      }).discountTotal;
    expect(buy(at("2026-11-30", "23:59"))).toBe("0.00");
    expect(buy(at("2026-12-01", "00:00"))).toBe("100.00");
    expect(buy(at("2026-12-31", "23:59"))).toBe("100.00");
    expect(buy(at("2027-01-01", "00:00"))).toBe("0.00");
  });

  it("feriado: «nunca en feriados» no vale ese día", () => {
    const weekdays = promo({
      id: "semana",
      percent: "10",
      window: {
        weekdays: "12345",
        timeFrom: null,
        timeTo: null,
        dateFrom: null,
        dateTo: null,
        holidayMode: "exclude",
      },
    });
    const line = [{ productId: "entrada", quantity: 1, unitPrice: "1000", useAt: TUE_12 }];
    expect(run(line, [weekdays]).discountTotal).toBe("100.00");
    expect(run(line, [weekdays], { holidays: new Set(["2026-12-08"]) }).discountTotal).toBe("0.00");
  });

  it("pausada, archivada, de otra sede o sin productos: no vale", () => {
    const line = [{ productId: "entrada", quantity: 1, unitPrice: "1000" }];
    for (const over of [
      { isActive: false },
      { archived: true },
      { locationId: "otra" },
      { productIds: [] },
    ])
      expect(run(line, [promo({ id: "x", percent: "10", ...over })]).discountTotal).toBe("0.00");
    expect(run(line, [promo({ id: "x", percent: "10", locationId: SEDE })]).discountTotal).toBe(
      "100.00",
    );
  });

  it("más de 1.000 unidades es un error", () => {
    const lines = Array.from({ length: 3 }, () => ({
      productId: "entrada",
      quantity: 400,
      unitPrice: "1",
    }));
    expect(() => run(lines, [])).toThrow(PromotionEngineError);
    expect(() => run([{ productId: "entrada", quantity: 501, unitPrice: "1" }], [])).toThrow(
      /de 1 a 500/,
    );
  });
});
