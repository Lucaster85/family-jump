import { describe, expect, it } from "vitest";
import { EnvError, parseEnv } from "./env";

const valid = {
  APP_ENV: "local",
  APP_URL: "http://localhost:3000",
  DATABASE_URL: "mysql://user:pass@localhost:3306/db",
  MIGRATION_DATABASE_URL: "mysql://owner:pass@localhost:3306/db",
};

describe("env", () => {
  it("acepta las variables obligatorias y completa los valores por defecto", () => {
    const env = parseEnv(valid);
    expect(env.APP_ENV).toBe("local");
    expect(env.EMAIL_PROVIDER).toBe("none");
    expect(env.SENTRY_DSN).toBeUndefined();
  });

  it("trata una variable vacía como no definida", () => {
    expect(parseEnv({ ...valid, SENTRY_DSN: "" }).SENTRY_DSN).toBeUndefined();
  });

  it("corta con un mensaje que lista todo lo que falta", () => {
    expect(() => parseEnv({})).toThrow(EnvError);
    try {
      parseEnv({});
    } catch (error) {
      const message = (error as Error).message;
      for (const name of ["APP_ENV", "APP_URL", "DATABASE_URL", "MIGRATION_DATABASE_URL"]) {
        expect(message).toContain(name);
      }
    }
  });

  it("rechaza valores inválidos", () => {
    expect(() => parseEnv({ ...valid, APP_ENV: "staging" })).toThrow(EnvError);
    expect(() => parseEnv({ ...valid, APP_URL: "no es una url" })).toThrow(EnvError);
  });

  it("con email Resend exige la clave y el remitente", () => {
    expect(() => parseEnv({ ...valid, EMAIL_PROVIDER: "resend" })).toThrow(/RESEND_API_KEY/);
    expect(
      parseEnv({
        ...valid,
        EMAIL_PROVIDER: "resend",
        RESEND_API_KEY: "re_test",
        EMAIL_FROM: "no-reply@example.com",
      }).EMAIL_PROVIDER,
    ).toBe("resend");
  });
});
