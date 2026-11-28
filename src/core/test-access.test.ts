import { describe, expect, it } from "vitest";
import { checkTestAccess } from "./test-access";

const basic = (user: string, password: string) =>
  "Basic " + Buffer.from(`${user}:${password}`).toString("base64");

describe("acceso al ambiente de test", () => {
  it("deja pasar con usuario y contraseña correctos", () => {
    expect(
      checkTestAccess(basic("equipo", "clave:con:dos:puntos"), "equipo", "clave:con:dos:puntos"),
    ).toBe(true);
  });

  it("rechaza sin credenciales o con credenciales mal formadas", () => {
    expect(checkTestAccess(null, "equipo", "clave")).toBe(false);
    expect(checkTestAccess("", "equipo", "clave")).toBe(false);
    expect(checkTestAccess("Bearer abc", "equipo", "clave")).toBe(false);
    expect(
      checkTestAccess("Basic " + Buffer.from("sinpuntos").toString("base64"), "equipo", "clave"),
    ).toBe(false);
  });

  it("rechaza usuario o contraseña incorrectos", () => {
    expect(checkTestAccess(basic("otro", "clave"), "equipo", "clave")).toBe(false);
    expect(checkTestAccess(basic("equipo", "mala"), "equipo", "clave")).toBe(false);
  });

  it("si las credenciales no están configuradas, no entra nadie", () => {
    expect(checkTestAccess(basic("", ""), undefined, undefined)).toBe(false);
    expect(checkTestAccess(basic("", ""), "", "")).toBe(false);
  });
});
