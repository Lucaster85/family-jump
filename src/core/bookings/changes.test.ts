import { describe, expect, it } from "vitest";
import { customerReprogramBlocker, priceDifference, shouldRebill } from "./changes";

// Reglas puras de cancelar y reprogramar (plan de la etapa 4, paso RS10).
describe("qué hacer con el dinero al reprogramar", () => {
  const rebill = (currentTotal: string, newTotal: string, payments: string[]) =>
    shouldRebill({ currentTotal, newTotal, payments });

  it("sin cobros se acredita y se vende de nuevo, cambie o no el precio", () => {
    expect(rebill("100.00", "100.00", [])).toBe(true);
    expect(rebill("100.00", "50.00", [])).toBe(true);
  });

  it("pagada: solo si ahora cuesta más; igual o menos no emite nada (sin devolución)", () => {
    expect(rebill("100.00", "200.00", ["100.00"])).toBe(true);
    expect(rebill("100.00", "100.00", ["100.00"])).toBe(false);
    expect(rebill("100.00", "50.00", ["100.00"])).toBe(false);
  });

  it("con saldo pendiente se factura el precio nuevo si cambió", () => {
    expect(rebill("100.00", "50.00", ["40.00"])).toBe(true);
    expect(rebill("100.00", "100.00", ["40.00"])).toBe(false);
  });
});

describe("reglas del portal", () => {
  const now = new Date("2027-03-01T12:00:00Z");
  const facts = {
    status: "confirmed",
    paid: true,
    startsAt: new Date("2027-03-03T12:00:00Z"),
    now,
    hoursBefore: 24,
    timesUsed: 0,
    maxTimes: 1,
  };

  it("deja cambiar una confirmada y paga, con anticipación y veces disponibles", () => {
    expect(customerReprogramBlocker(facts)).toBeNull();
    expect(
      customerReprogramBlocker({ ...facts, startsAt: new Date("2027-03-02T12:00:00Z") }),
    ).toBeNull();
  });

  it("no deja: sin pagar, sin confirmar, a 23 horas o ya usadas las veces", () => {
    expect(customerReprogramBlocker({ ...facts, paid: false })).toMatch("pagadas");
    expect(customerReprogramBlocker({ ...facts, status: "cancelled" })).toMatch("confirmadas");
    expect(
      customerReprogramBlocker({ ...facts, startsAt: new Date("2027-03-02T11:00:00Z") }),
    ).toMatch("24 horas");
    expect(customerReprogramBlocker({ ...facts, timesUsed: 1 })).toMatch("todas las veces");
  });
});

describe("la diferencia de cada hora", () => {
  const format = (amount: string) => `$${amount}`;
  it("dice mismo precio, cuánto más o cuánto menos", () => {
    expect(priceDifference("100.00", "100.00", format)).toBe("Mismo precio");
    expect(priceDifference("100.00", "120.00", format)).toBe("+$20.00");
    expect(priceDifference("100.00", "90.00", format)).toBe("−$10.00");
  });
});
