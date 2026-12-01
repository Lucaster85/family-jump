import { describe, expect, it } from "vitest";
import { MODULE_KEYS } from "../modules/modules";
import { SETTINGS, isSettingKey, type SettingKey } from "./registry";

const entries = Object.entries(SETTINGS) as [SettingKey, (typeof SETTINGS)[SettingKey]][];

describe("registro de configuración", () => {
  it("cada clave es <ámbito>.<nombre> y no se repite", () => {
    const keys = entries.map(([key]) => key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const [key, definition] of entries) {
      expect(key).toBe(`${definition.scope}.${definition.name}`);
      expect(definition.label.length).toBeGreaterThan(0);
      expect(definition.description.length).toBeGreaterThan(0);
    }
  });

  it("tiene las claves de la etapa 0", () => {
    expect(entries.map(([key]) => key).sort()).toEqual(
      [
        "business.brand",
        "business.contact",
        "business.identity",
        "business.security",
        "business.social",
        "business.web",
        "platform.captcha",
        "platform.modules",
        "platform.theme",
      ].sort(),
    );
  });

  it("cada valor por defecto cumple su propio esquema", () => {
    for (const [, definition] of entries) {
      expect(definition.schema.safeParse(definition.defaultValue).success).toBe(true);
    }
  });

  it("no existen claves fuera del registro", () => {
    expect(isSettingKey("platform.modules")).toBe(true);
    expect(isSettingKey("platform.inventada")).toBe(false);
    expect(isSettingKey("toString")).toBe(false);
  });

  it("los valores iniciales de seguridad son los de D5", () => {
    expect(SETTINGS["business.security"].defaultValue).toEqual({
      pinMinLength: 4,
      pinMaxLength: 6,
      pinMaxFailedAttempts: 5,
      pinLockMinutes: 15,
      stationMaxFailedAttempts: 15,
      stationWindowMinutes: 15,
      stationLockMinutes: 15,
      operatorIdleMinutes: 5,
      sessionHours: 12,
      sessionIdleMinutes: 30,
      passwordMinLength: 10,
    });
  });

  it("valida los módulos: solo los conocidos y sin repetir", () => {
    const schema = SETTINGS["platform.modules"].schema;
    expect(schema.safeParse(["bookings", "cms"]).success).toBe(true);
    expect(schema.safeParse(["bookings", "bookings"]).success).toBe(false);
    expect(schema.safeParse(["inventada"]).success).toBe(false);
    expect(MODULE_KEYS).toHaveLength(12);
  });

  it("valida los colores de marca y el contacto", () => {
    const brand = SETTINGS["business.brand"].schema;
    expect(
      brand.safeParse({ logoKey: null, primary: "#112233", secondary: "#abcdef" }).success,
    ).toBe(true);
    expect(brand.safeParse({ logoKey: null, primary: "rojo", secondary: "#abcdef" }).success).toBe(
      false,
    );
    expect(brand.safeParse({ logoKey: null, primary: "red;}", secondary: "#abcdef" }).success).toBe(
      false,
    );
    const contact = SETTINGS["business.contact"].schema;
    expect(
      contact.safeParse({ phone: "", whatsapp: "", email: "no-es-email", address: "" }).success,
    ).toBe(false);
    expect(
      contact.safeParse({ phone: "", whatsapp: "", email: "hola@ejemplo.com", address: "" })
        .success,
    ).toBe(true);
  });

  it("la seguridad no acepta un PIN con mínimo mayor al máximo ni valores fuera de rango", () => {
    const schema = SETTINGS["business.security"].schema;
    const base = SETTINGS["business.security"].defaultValue;
    expect(schema.safeParse({ ...base, pinMinLength: 7, pinMaxLength: 5 }).success).toBe(false);
    expect(schema.safeParse({ ...base, passwordMinLength: 3 }).success).toBe(false);
    expect(schema.safeParse({ ...base, pinMaxFailedAttempts: 0 }).success).toBe(false);
  });
});
