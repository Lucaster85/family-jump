import { describe, expect, it } from "vitest";
import { TestDatabaseError, parseTestDatabaseUrl } from "../helpers/test-database";

describe("protección de la base de pruebas", () => {
  it("acepta una base que termina en _test y separa el servidor", () => {
    const parsed = parseTestDatabaseUrl("mysql://user:pass@localhost:3306/family_jump_test");
    expect(parsed.name).toBe("family_jump_test");
    expect(parsed.serverUrl).toBe("mysql://user:pass@localhost:3306/");
  });

  it("rechaza una base que no termina en _test", () => {
    expect(() => parseTestDatabaseUrl("mysql://user:pass@localhost:3306/family_jump")).toThrow(
      TestDatabaseError,
    );
    expect(() => parseTestDatabaseUrl("mysql://user:pass@localhost:3306/")).toThrow(
      TestDatabaseError,
    );
  });

  it("rechaza una dirección ausente o rota", () => {
    expect(() => parseTestDatabaseUrl(undefined)).toThrow(/TEST_DATABASE_URL/);
    expect(() => parseTestDatabaseUrl("no es una url")).toThrow(TestDatabaseError);
  });
});
