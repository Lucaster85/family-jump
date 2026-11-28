import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

describe("migraciones", () => {
  it("el esquema del código y las migraciones coinciden (db:check)", () => {
    const result = spawnSync("npx", ["tsx", "scripts/db-check.ts"], {
      cwd: process.cwd(),
      encoding: "utf8",
    });
    expect(result.status, result.stdout + result.stderr).toBe(0);
  }, 60_000);
});
