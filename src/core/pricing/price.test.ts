import { describe, expect, it } from "vitest";
import { resolveUnitPrice, type PriceRuleData } from "./price";

const TZ = "America/Argentina/Buenos_Aires";
const SEDE = "sede-1";
const OTRA = "sede-2";
const ABIERTA = { id: "abierta", price: null };
const CERRADA = { id: "cerrada", price: null };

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

// Ejemplo de la sección 4.2 del plan: "Cumple Jump", base $20.000.
const RULES: PriceRuleData[] = [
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
const HOLIDAYS = new Set(["2026-12-07"]);

/** Hora de Buenos Aires (UTC-3) como instante. */
const at = (date: string, time: string) => new Date(`${date}T${time}:00-03:00`);

function price(
  when: Date,
  variant: { id: string; price: string | null } | null,
  rules = RULES,
  options: { locationId?: string; holidays?: Set<string> } = {},
) {
  return resolveUnitPrice({
    product: { basePrice: "20000" },
    variant,
    locationId: options.locationId ?? SEDE,
    rules,
    at: when,
    holidays: options.holidays ?? HOLIDAYS,
    timeZone: TZ,
  });
}

describe("resolveUnitPrice: los ejemplos de 4.2", () => {
  it("sala cerrada, sábado 12/12 a las 15: regla 1, $32.000; sala abierta: regla 2, $28.000", () => {
    expect(price(at("2026-12-12", "15:00"), CERRADA)).toEqual({
      price: "32000.00",
      source: "rule",
      ruleId: "r1",
      ruleName: "Sábados y feriados",
    });
    expect(price(at("2026-12-12", "15:00"), ABIERTA)).toMatchObject({
      price: "28000.00",
      ruleId: "r2",
    });
  });

  it("sala abierta, lunes 7/12 feriado: regla 2 ($28.000); la 4 no aplica porque excluye feriados", () => {
    expect(price(at("2026-12-07", "15:00"), ABIERTA)).toMatchObject({
      price: "28000.00",
      ruleId: "r2",
    });
    // El mismo lunes sin feriado: regla 4.
    expect(price(at("2026-12-07", "15:00"), ABIERTA, RULES, { holidays: new Set() })).toMatchObject(
      {
        price: "22000.00",
        ruleId: "r4",
      },
    );
  });

  it("viernes: $25.000; domingo: ninguna regla, precio base", () => {
    expect(price(at("2026-12-11", "15:00"), ABIERTA)).toMatchObject({
      price: "25000.00",
      ruleId: "r3",
    });
    expect(price(at("2026-12-13", "15:00"), ABIERTA)).toEqual({
      price: "20000.00",
      source: "base",
      ruleId: null,
      ruleName: null,
    });
  });

  it("una regla «desde» puesta primera tapa a las demás desde esa fecha", () => {
    const withIncrease = [
      rule({
        id: "r0",
        name: "Aumento de enero",
        dateFrom: "2027-01-01",
        price: "35000",
        position: 0,
      }),
      ...RULES,
    ];
    expect(price(at("2026-12-31", "15:00"), ABIERTA, withIncrease)).toMatchObject({ ruleId: "r4" });
    expect(price(at("2027-01-01", "15:00"), ABIERTA, withIncrease)).toMatchObject({
      price: "35000.00",
      ruleId: "r0",
    });
  });
});

describe("resolveUnitPrice: bordes", () => {
  const morning = [
    rule({ id: "m", weekdays: "1234567", timeFrom: "10:00", timeTo: "14:00", price: "100" }),
  ];

  it("la hora es [desde, hasta): a las 10:00 vale, a las 14:00 ya no", () => {
    expect(price(at("2026-12-09", "09:59"), null, morning).source).toBe("base");
    expect(price(at("2026-12-09", "10:00"), null, morning).ruleId).toBe("m");
    expect(price(at("2026-12-09", "13:59"), null, morning).ruleId).toBe("m");
    expect(price(at("2026-12-09", "14:00"), null, morning).source).toBe("base");
  });

  it("las fechas son inclusivas", () => {
    const december = [
      rule({ id: "d", dateFrom: "2026-12-10", dateTo: "2026-12-20", price: "100" }),
    ];
    expect(price(at("2026-12-09", "12:00"), null, december).source).toBe("base");
    expect(price(at("2026-12-10", "00:00"), null, december).ruleId).toBe("d");
    expect(price(at("2026-12-20", "23:59"), null, december).ruleId).toBe("d");
    expect(price(at("2026-12-21", "00:00"), null, december).source).toBe("base");
  });

  it("feriado en las tres opciones", () => {
    const monday = at("2026-12-07", "12:00");
    const asWeekday = [rule({ id: "a", weekdays: "6", price: "1" })];
    const include = [rule({ id: "i", weekdays: "6", holidayMode: "include", price: "1" })];
    const onlyHolidays = [rule({ id: "o", weekdays: "", holidayMode: "include", price: "1" })];
    const exclude = [rule({ id: "e", weekdays: "1", holidayMode: "exclude", price: "1" })];
    expect(price(monday, null, asWeekday).source).toBe("base");
    expect(price(monday, null, include).ruleId).toBe("i");
    expect(price(monday, null, onlyHolidays).ruleId).toBe("o");
    expect(price(at("2026-12-08", "12:00"), null, onlyHolidays).source).toBe("base");
    expect(price(monday, null, exclude).source).toBe("base");
    expect(price(monday, null, exclude, { holidays: new Set() }).ruleId).toBe("e");
  });

  it("sin variante pedida, solo cuentan las reglas de todas las modalidades", () => {
    expect(price(at("2026-12-12", "15:00"), null)).toMatchObject({ ruleId: "r2" });
  });

  it("sin regla, el precio de la variante si tiene; si no, el base", () => {
    expect(price(at("2026-12-13", "15:00"), { id: "abierta", price: "21000" })).toEqual({
      price: "21000.00",
      source: "variant",
      ruleId: null,
      ruleName: null,
    });
  });

  it("una regla de otra sede no vale; una de todas las sedes, sí", () => {
    const rules = [
      rule({ id: "otra", locationId: OTRA, price: "1", position: 1 }),
      rule({ id: "todas", price: "2", position: 2 }),
    ];
    expect(price(at("2026-12-09", "12:00"), null, rules)).toMatchObject({ ruleId: "todas" });
    expect(price(at("2026-12-09", "12:00"), null, rules, { locationId: OTRA })).toMatchObject({
      ruleId: "otra",
    });
  });

  it("una regla archivada no vale, y el orden manda aunque vengan desordenadas", () => {
    const rules = [
      rule({ id: "segunda", price: "2", position: 2 }),
      rule({ id: "archivada", price: "0", position: 0, archived: true }),
      rule({ id: "primera", price: "1", position: 1 }),
    ];
    expect(price(at("2026-12-09", "12:00"), null, rules).ruleId).toBe("primera");
  });

  it("la hora que cuenta es la del negocio: las 23:30 del viernes en Buenos Aires son sábado en UTC", () => {
    const friday = new Date("2026-12-12T02:30:00Z"); // viernes 11/12 23:30 en Buenos Aires
    expect(price(friday, ABIERTA)).toMatchObject({ ruleId: "r3" });
  });
});
