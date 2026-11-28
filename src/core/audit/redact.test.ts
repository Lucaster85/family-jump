import { describe, expect, it } from "vitest";
import { REDACTED, redactSensitive } from "./redact";

describe("limpieza de datos sensibles", () => {
  it("quita contraseñas, PIN, claves, tokens y códigos, a cualquier profundidad", () => {
    const cleaned = redactSensitive({
      name: "Ana",
      password: "123",
      newPassword: "abc",
      pin: "4321",
      pinHash: "x",
      apiKey: "k",
      api_key: "k",
      token: "t",
      accessToken: "t",
      verificationCode: "999999",
      code: "000000",
      otp: "111111",
      clientSecret: "s",
      nested: { staff: [{ pin: "1111", role: "admin" }], authorization: "Bearer x" },
    }) as Record<string, unknown>;

    expect(cleaned.name).toBe("Ana");
    for (const key of [
      "password",
      "newPassword",
      "pin",
      "pinHash",
      "apiKey",
      "api_key",
      "token",
      "accessToken",
      "code",
      "otp",
      "clientSecret",
    ]) {
      expect(cleaned[key], key).toBe(REDACTED);
    }
    expect((cleaned.nested as { staff: { pin: string; role: string }[] }).staff[0]).toEqual({
      pin: REDACTED,
      role: "admin",
    });
    expect((cleaned.nested as { authorization: string }).authorization).toBe(REDACTED);
    expect(JSON.stringify(cleaned)).not.toMatch(/4321|1111|999999|Bearer/);
  });

  it("no toca nombres parecidos que no son sensibles ni modifica el original", () => {
    const original = { shipping: "calle 1", opinion: "ok", pin: "1234" };
    const cleaned = redactSensitive(original) as typeof original;
    expect(cleaned.shipping).toBe("calle 1");
    expect(cleaned.opinion).toBe("ok");
    expect(original.pin).toBe("1234");
  });

  it("pasa los valores simples y las fechas", () => {
    expect(redactSensitive("texto")).toBe("texto");
    expect(redactSensitive(null)).toBeNull();
    expect(redactSensitive({ at: new Date("2026-03-16T01:00:00Z") })).toEqual({
      at: "2026-03-16T01:00:00.000Z",
    });
  });
});
