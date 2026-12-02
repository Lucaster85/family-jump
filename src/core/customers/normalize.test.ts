import { describe, expect, it } from "vitest";
import {
  classifySearch,
  isValidDocument,
  normalizeDocument,
  normalizeEmail,
  normalizePhone,
} from "./normalize";

describe("documento", () => {
  it("saca puntos, espacios y guiones, y pasa a mayúsculas", () => {
    expect(normalizeDocument("30.123.456")).toBe("30123456");
    expect(normalizeDocument("30 123 456")).toBe("30123456");
    expect(normalizeDocument("aa 123456")).toBe("AA123456");
    expect(normalizeDocument("x-12-34")).toBe("X1234");
  });

  it("valida según el tipo", () => {
    expect(isValidDocument("dni", "30123456")).toBe(true);
    expect(isValidDocument("dni", "1234567")).toBe(true);
    expect(isValidDocument("dni", "123456")).toBe(false);
    expect(isValidDocument("dni", "AA123456")).toBe(false);
    expect(isValidDocument("passport", "AA123456")).toBe(true);
    expect(isValidDocument("passport", "A1234")).toBe(false);
    expect(isValidDocument("other", "X123")).toBe(true);
    expect(isValidDocument("other", "X12")).toBe(false);
  });
});

describe("email", () => {
  it("saca los espacios de los extremos y pasa a minúsculas, sin tocar los puntos", () => {
    expect(normalizeEmail("  Ana@Mail.COM ")).toBe("ana@mail.com");
    expect(normalizeEmail("ana.perez@gmail.com")).toBe("ana.perez@gmail.com");
  });
});

describe("teléfono", () => {
  it.each([
    ["+54 9 11 2345-6789", "1123456789"],
    ["011 15 2345 6789", "1123456789"],
    ["0351 15 512 3456", "3515123456"],
    ["11 2345 6789", "1123456789"],
    ["(011) 2345-6789", "1123456789"],
    ["0054 9 11 2345 6789", "1123456789"],
    ["02966 15 123456", "2966123456"],
    ["351 5123456", "3515123456"],
  ])("%s → %s", (raw, expected) => {
    expect(normalizePhone(raw)).toEqual({ value: expected, valid: true });
  });

  it("lo que no queda en 10 dígitos se guarda igual pero no es válido", () => {
    expect(normalizePhone("4567-8901")).toEqual({ value: "45678901", valid: false });
    expect(normalizePhone("")).toEqual({ value: "", valid: false });
    expect(normalizePhone("sin número")).toEqual({ value: "", valid: false });
  });

  it("nunca guarda más de 20 dígitos", () => {
    expect(normalizePhone("1".repeat(40)).value).toHaveLength(20);
  });
});

describe("qué camino toma la búsqueda", () => {
  it("un email si tiene @", () => {
    expect(classifySearch(" Ana@Mail.com ")).toEqual({ kind: "email", email: "ana@mail.com" });
  });

  it("un número si son al menos 7 dígitos, con o sin puntos, espacios o guiones", () => {
    expect(classifySearch("30.123.456")).toMatchObject({ kind: "number", digits: "30123456" });
    expect(classifySearch("+54 9 11 2345-6789")).toMatchObject({
      kind: "number",
      digits: "5491123456789",
    });
  });

  it("pocos dígitos o letras se buscan como nombre", () => {
    expect(classifySearch("12345")).toEqual({ kind: "name", words: ["12345"] });
    expect(classifySearch("Valen  Pérez")).toEqual({ kind: "name", words: ["Valen", "Pérez"] });
  });

  it("hasta cuatro palabras, sin comodines de la base", () => {
    expect(classifySearch("a b c d e f")).toEqual({ kind: "name", words: ["a", "b", "c", "d"] });
    expect(classifySearch("ana%_")).toEqual({ kind: "name", words: ["ana"] });
    expect(classifySearch("%%")).toEqual({ kind: "empty" });
    expect(classifySearch("   ")).toEqual({ kind: "empty" });
  });
});
