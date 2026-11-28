import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { clearSettingsCache, setSetting } from "../../src/core/settings";
import { getPool } from "../../src/core/db/client";
import { enabledModules, isModuleEnabled } from "../../src/core/modules";
import { createTestDb, truncateAll } from "../helpers/db";

const testDb = createTestDb();

beforeEach(async () => {
  await truncateAll(testDb);
  clearSettingsCache();
});
afterAll(async () => {
  await testDb.pool.end();
  await getPool().end();
});

describe("módulos", () => {
  it("por defecto no hay ninguno prendido", async () => {
    expect(await enabledModules()).toEqual([]);
    expect(await isModuleEnabled("bookings")).toBe(false);
  });

  it("prender y apagar un módulo cambia isModuleEnabled", async () => {
    await setSetting("platform.modules", ["bookings", "cms"], null);
    expect(await isModuleEnabled("bookings")).toBe(true);
    expect(await isModuleEnabled("cms")).toBe(true);
    expect(await isModuleEnabled("gastronomy")).toBe(false);

    await setSetting("platform.modules", ["cms"], null);
    expect(await isModuleEnabled("bookings")).toBe(false);
    expect(await isModuleEnabled("cms")).toBe(true);
  });
});
