import { describe, expect, it } from "vitest";
import type { PriceRuleData } from "./price";
import { addDays, buildWeekMap, mapHours, weekStartOf } from "./week-map";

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

const RULES = [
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
];

const map = (over: Partial<Parameters<typeof buildWeekMap>[0]> = {}) =>
  buildWeekMap({
    product: { basePrice: "20000" },
    variant: { id: "abierta", price: null },
    locationId: "sede",
    rules: RULES,
    date: "2026-12-09",
    holidays: new Map([["2026-12-07", "Inmaculada Concepción (puente)"]]),
    hours: { start: 600, end: 1200 },
    ...over,
  });

describe("semanas", () => {
  it("el lunes de la semana y sumar días", () => {
    expect(weekStartOf("2026-12-09")).toBe("2026-12-07");
    expect(weekStartOf("2026-12-13")).toBe("2026-12-07");
    expect(weekStartOf("2026-12-07")).toBe("2026-12-07");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("horas del mapa: de la menor apertura al mayor cierre; sin horarios, 08:00 a 24:00", () => {
    expect(mapHours([])).toEqual({ start: 480, end: 1440 });
    expect(
      mapHours([
        { opensAt: "10:00:00", closesAt: "20:00:00" },
        { opensAt: "09:30", closesAt: "22:00" },
      ]),
    ).toEqual({ start: 570, end: 1320 });
  });
});

describe("buildWeekMap", () => {
  it("el ejemplo de 4.2 con sala abierta: el sábado y el feriado a $28.000 y el domingo con el base", () => {
    const days = map();
    expect(days.map((d) => d.date)).toEqual([
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
    ]);
    const prices = days.map((d) => d.segments.map((s) => [s.price, s.source]));
    expect(prices).toEqual([
      [["28000.00", "rule"]],
      [["22000.00", "rule"]],
      [["22000.00", "rule"]],
      [["22000.00", "rule"]],
      [["25000.00", "rule"]],
      [["28000.00", "rule"]],
      [["20000.00", "base"]],
    ]);
    expect(days[0].holidayName).toBe("Inmaculada Concepción (puente)");
    expect(days[6].segments[0]).toMatchObject({ from: 600, to: 1200, source: "base" });
  });

  it("los tramos cambian donde cambia el precio", () => {
    const days = map({
      rules: [
        rule({
          id: "manana",
          name: "Mañana",
          weekdays: "1234567",
          timeFrom: "10:00",
          timeTo: "14:00",
          price: "15000",
        }),
      ],
      hours: { start: 480, end: 1440 },
    });
    expect(days[2].segments.map((s) => [s.from, s.to, s.price])).toEqual([
      [480, 600, "20000.00"],
      [600, 840, "15000.00"],
      [840, 1440, "20000.00"],
    ]);
  });

  it("mover una regla general arriba de una de modalidad sí cambia; dos que no se pisan, no", () => {
    const cerrada = { id: "cerrada", price: null };
    expect(map({ variant: cerrada })[5].segments[0].price).toBe("32000.00");
    const swapped = RULES.map((r) =>
      r.id === "r1" ? { ...r, position: 2 } : r.id === "r2" ? { ...r, position: 1 } : r,
    );
    expect(map({ variant: cerrada, rules: swapped })[5].segments[0].price).toBe("28000.00");
    const noOverlap = RULES.map((r) => (r.id === "r4" ? { ...r, position: 0 } : r));
    expect(map({ rules: noOverlap }).map((d) => d.segments[0].price)).toEqual(
      map().map((d) => d.segments[0].price),
    );
  });

  it("una regla con «desde» aparece solo desde esa semana", () => {
    const increase = [
      rule({ id: "r0", dateFrom: "2026-12-14", price: "35000", position: 0 }),
      ...RULES,
    ];
    expect(map({ rules: increase }).every((d) => d.segments[0].price !== "35000.00")).toBe(true);
    expect(
      map({ rules: increase, date: "2026-12-16" }).every((d) => d.segments[0].price === "35000.00"),
    ).toBe(true);
  });
});
