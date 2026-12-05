import { describe, expect, it } from "vitest";
import {
  formatMoney,
  MoneyError,
  addMoney,
  compareMoney,
  fromDbMoney,
  isZeroMoney,
  mulMoney,
  parseMoney,
  percentOf,
  roundMoney,
  subMoney,
  sumMoney,
  toDbMoney,
} from "./money";

describe("money", () => {
  it("no usa coma flotante: 0.1 + 0.2 da exactamente 0.30", () => {
    expect(toDbMoney(addMoney("0.10", "0.20"))).toBe("0.30");
    expect(0.1 + 0.2).not.toBe(0.3); // el problema que evitamos
  });

  it("suma una lista sin errores de redondeo", () => {
    const amounts = Array.from({ length: 10 }, () => "0.10");
    expect(toDbMoney(sumMoney(amounts))).toBe("1.00");
    expect(toDbMoney(sumMoney([]))).toBe("0.00");
  });

  it("resta y multiplica", () => {
    expect(toDbMoney(subMoney("10.00", "0.01"))).toBe("9.99");
    expect(toDbMoney(subMoney("1.00", "2.50"))).toBe("-1.50");
    expect(toDbMoney(mulMoney("19.99", "3"))).toBe("59.97");
  });

  it("redondea a dos decimales, mitad hacia arriba", () => {
    expect(toDbMoney(roundMoney("1.005"))).toBe("1.01");
    expect(toDbMoney(roundMoney("1.004"))).toBe("1.00");
    expect(toDbMoney(roundMoney("2.675"))).toBe("2.68"); // con float daría 2.67
    expect(toDbMoney(roundMoney("-1.005"))).toBe("-1.01");
  });

  it("calcula porcentajes", () => {
    expect(toDbMoney(percentOf("200.00", "21"))).toBe("42.00");
    expect(toDbMoney(percentOf("99.99", "10"))).toBe("10.00");
    expect(toDbMoney(percentOf("0.05", "10"))).toBe("0.01"); // 0.005 sube
    expect(toDbMoney(percentOf("100.00", "0"))).toBe("0.00");
  });

  it("convierte desde y hacia el texto de la base", () => {
    expect(toDbMoney("1234.5")).toBe("1234.50");
    expect(toDbMoney("7")).toBe("7.00");
    expect(fromDbMoney("1234.50").toFixed(2)).toBe("1234.50");
    expect(toDbMoney(fromDbMoney("0.00"))).toBe("0.00");
  });

  it("rechaza textos que no son un monto, incluida la coma decimal", () => {
    expect(() => parseMoney("12,50")).toThrow(MoneyError);
    expect(() => parseMoney("abc")).toThrow(MoneyError);
    expect(() => parseMoney("")).toThrow(MoneyError);
    expect(() => parseMoney("1e3")).toThrow(MoneyError);
  });

  it("compara y detecta cero", () => {
    expect(compareMoney("1.00", "2.00")).toBe(-1);
    expect(compareMoney("2.00", "2.0")).toBe(0);
    expect(compareMoney("3.00", "2.00")).toBe(1);
    expect(isZeroMoney("0.00")).toBe(true);
    expect(isZeroMoney("0.01")).toBe(false);
  });
});

describe("monto para mostrar", () => {
  it("usa punto de miles y coma decimal, sin decimales si son cero", () => {
    expect(formatMoney("3500.00")).toBe("$ 3.500");
    expect(formatMoney("1234.5")).toBe("$ 1.234,50");
    expect(formatMoney("0")).toBe("$ 0");
    expect(formatMoney("99999999.99")).toBe("$ 99.999.999,99");
    expect(formatMoney("999")).toBe("$ 999");
    expect(formatMoney("-1500.25")).toBe("-$ 1.500,25");
  });
});
