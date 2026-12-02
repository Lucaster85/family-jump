import { describe, expect, it } from "vitest";
import { formatCuit, isValidCuit, normalizeCuit } from "./cuit";

describe("CUIT", () => {
  it("acepta uno válido con o sin guiones", () => {
    expect(isValidCuit("20-12345678-6")).toBe(true);
    expect(isValidCuit("20123456786")).toBe(true);
    expect(isValidCuit("30-71234567-1")).toBe(isValidCuit("30712345671"));
  });

  it("rechaza el dígito verificador equivocado, el largo equivocado y las letras", () => {
    expect(isValidCuit("20-12345678-0")).toBe(false);
    expect(isValidCuit("2012345678")).toBe(false);
    expect(isValidCuit("2012345678A")).toBe(false);
    expect(isValidCuit("")).toBe(false);
  });

  it("normaliza y da formato", () => {
    expect(normalizeCuit("20-12345678-6")).toBe("20123456786");
    expect(formatCuit("20123456786")).toBe("20-12345678-6");
  });
});
