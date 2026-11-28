import { describe, expect, it } from "vitest";
import { formatMoneyInput, normalizeMoneyInput } from "./money-input";

describe("campo de monto", () => {
  it("acepta coma o punto decimal y devuelve punto", () => {
    expect(normalizeMoneyInput("1234,5")).toBe("1234.5");
    expect(normalizeMoneyInput("1234.5")).toBe("1234.5");
    expect(normalizeMoneyInput(" 10 ")).toBe("10");
  });

  it("rechaza lo que no es un monto", () => {
    expect(normalizeMoneyInput("")).toBeNull();
    expect(normalizeMoneyInput("abc")).toBeNull();
    expect(normalizeMoneyInput("1.000,50")).toBeNull();
    expect(normalizeMoneyInput("1e3")).toBeNull();
  });

  it("muestra siempre dos decimales", () => {
    expect(formatMoneyInput("1234,5")).toBe("1234.50");
    expect(formatMoneyInput("7")).toBe("7.00");
    expect(formatMoneyInput("abc")).toBe("abc");
  });
});
