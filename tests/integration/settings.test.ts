import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { settings } from "../../src/core/db/schema";
import { SETTINGS } from "../../src/core/settings/registry";
import { SettingError, createSettingsService } from "../../src/core/settings/service";
import { newId } from "../../src/core/ids";
import { createTestDb, truncateAll } from "../helpers/db";

const testDb = createTestDb();
const { db } = testDb;

let clock = new Date("2026-03-16T12:00:00Z");
const service = createSettingsService(() => db, { now: () => clock });

beforeEach(async () => {
  await truncateAll(testDb);
  service.clearSettingsCache();
  clock = new Date("2026-03-16T12:00:00Z");
});
afterAll(async () => {
  await testDb.pool.end();
});

describe("configuración", () => {
  it("leer una clave sin fila devuelve su valor por defecto", async () => {
    expect(await service.getSetting("business.identity")).toEqual({ name: "Mi negocio" });
    expect(await service.getSetting("platform.modules")).toEqual([]);
    expect(await service.getSetting("business.security")).toEqual(
      SETTINGS["business.security"].defaultValue,
    );
  });

  it("guarda, lee y actualiza una clave (una sola fila por clave)", async () => {
    const actor = newId();
    await service.setSetting("business.identity", { name: "Salto Alto" }, actor);
    expect(await service.getSetting("business.identity")).toEqual({ name: "Salto Alto" });

    await service.setSetting("business.identity", { name: "Salto Alto Belgrano" }, null);
    expect(await service.getSetting("business.identity")).toEqual({ name: "Salto Alto Belgrano" });

    const rows = await db.select().from(settings);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      scope: "business",
      key: "identity",
      createdBy: actor,
      updatedBy: null,
    });
  });

  it("guardar un valor que no cumple el esquema falla y no deja nada", async () => {
    await expect(
      service.setSetting(
        "business.brand",
        { logoKey: null, primary: "rojo", secondary: "#000000" },
        null,
      ),
    ).rejects.toThrow(SettingError);
    expect(await db.select().from(settings)).toHaveLength(0);
    expect((await service.getSetting("business.brand")).primary).toBe("#1e40af");
  });

  it("rechaza una clave que no está en el registro", async () => {
    await expect(service.getSetting("platform.inventada" as never)).rejects.toThrow(SettingError);
    await expect(
      service.setSetting("platform.inventada" as never, 1 as never, null),
    ).rejects.toThrow(SettingError);
  });

  it("el caché dura 30 segundos y el proceso que escribe lo borra al instante", async () => {
    await service.setSetting("business.identity", { name: "Uno" }, null);
    expect(await service.getSetting("business.identity")).toEqual({ name: "Uno" });

    // Otro proceso cambia la fila: este sigue viendo el valor cacheado hasta que vence.
    await db.execute(
      sql`UPDATE settings SET value = JSON_OBJECT('name', 'Otro proceso') WHERE \`key\` = 'identity'`,
    );
    expect(await service.getSetting("business.identity")).toEqual({ name: "Uno" });

    clock = new Date(clock.getTime() + 29_000);
    expect(await service.getSetting("business.identity")).toEqual({ name: "Uno" });
    clock = new Date(clock.getTime() + 2_000);
    expect(await service.getSetting("business.identity")).toEqual({ name: "Otro proceso" });

    // El proceso que escribe ve su cambio enseguida, sin esperar el vencimiento.
    await service.setSetting("business.identity", { name: "Dos" }, null);
    expect(await service.getSetting("business.identity")).toEqual({ name: "Dos" });
  });

  it("si lo guardado ya no cumple el esquema, usa el valor por defecto", async () => {
    await db.insert(settings).values({
      id: newId(),
      scope: "platform",
      key: "modules",
      value: ["modulo-que-ya-no-existe"],
      createdAt: clock,
      updatedAt: clock,
    });
    expect(await service.getSetting("platform.modules")).toEqual([]);
  });
});
