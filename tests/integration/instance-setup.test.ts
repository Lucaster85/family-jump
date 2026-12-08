import mysql from "mysql2/promise";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ensureSuperadmin } from "../../src/core/auth";
import {
  APPEND_ONLY_TABLES,
  REQUIRED_VARIABLES,
  SetupError,
  checkVariables,
  ensureAppDatabaseUser,
  NO_DELETE_TABLES,
  generateInstanceSecrets,
  runMigrations,
  seedInstance,
} from "../../src/core/instance/setup";
import { createDb } from "../../src/core/db/client";
import { getEffectivePermissions } from "../../src/core/staff";
import { parseTestDatabaseUrl } from "../helpers/test-database";

const base = parseTestDatabaseUrl(process.env.TEST_DATABASE_URL);
const DB_NAME = "family_jump_setup_test";
const adminUrl = process.env.TEST_ADMIN_DATABASE_URL || base.serverUrl;
const dbUrl = (user?: string, password?: string) => {
  const url = new URL(base.serverUrl);
  if (user) {
    url.username = user;
    url.password = password ?? "";
  }
  url.pathname = `/${DB_NAME}`;
  return url.toString();
};

let canCreateUsers = false;
let admin: mysql.Connection;

beforeAll(async () => {
  admin = await mysql.createConnection({ uri: adminUrl });
  // La prueba usa una base vacía propia, aparte de las demás.
  await admin.query(`DROP DATABASE IF EXISTS \`${DB_NAME}\``);
  await admin.query(
    `CREATE DATABASE \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`,
  );
  try {
    await admin.query("CREATE USER IF NOT EXISTS 'fj_probe'@'%' IDENTIFIED BY 'x'");
    await admin.query("DROP USER 'fj_probe'@'%'");
    canCreateUsers = true;
  } catch {
    canCreateUsers = false;
  }
}, 60_000);

afterAll(async () => {
  await admin.query(`DROP DATABASE IF EXISTS \`${DB_NAME}\``);
  if (canCreateUsers) await admin.query("DROP USER IF EXISTS 'fj_app_test'@'%'");
  await admin.end();
});

const sizeOf = async (conn: mysql.Connection, table: string) => {
  const [rows] = await conn.query(`SELECT COUNT(*) AS total FROM \`${DB_NAME}\`.\`${table}\``);
  return Number((rows as { total: number }[])[0].total);
};

describe("variables y claves de la instancia", () => {
  const complete = {
    APP_ENV: "production",
    APP_URL: "https://x.com",
    DATABASE_URL: "mysql://a",
    MIGRATION_DATABASE_URL: "mysql://b",
    BETTER_AUTH_SECRET: "a".repeat(48),
    STAFF_SESSION_SECRET: "b".repeat(48),
    SUPERADMIN_EMAIL: "root@x.com",
    SUPERADMIN_PASSWORD: "una-clave-larga-1",
  };

  it("comprueba que estén todas las variables (las claves de sesión que faltan no son un error: se generan)", () => {
    expect(checkVariables(complete)).toEqual({ missing: [], secretsToGenerate: [] });
    const withoutSecrets = {
      ...complete,
      BETTER_AUTH_SECRET: undefined,
      STAFF_SESSION_SECRET: "corta",
    };
    expect(checkVariables(withoutSecrets)).toEqual({
      missing: [],
      secretsToGenerate: ["BETTER_AUTH_SECRET", "STAFF_SESSION_SECRET"],
    });
    expect(
      checkVariables({ ...complete, DATABASE_URL: undefined, SUPERADMIN_EMAIL: "" }).missing,
    ).toEqual(["DATABASE_URL", "SUPERADMIN_EMAIL"]);
    expect(REQUIRED_VARIABLES).toContain("SUPERADMIN_PASSWORD");
  });

  it("genera claves propias, largas y distintas en cada corrida", () => {
    const first = generateInstanceSecrets();
    const second = generateInstanceSecrets();
    expect(Object.keys(first)).toEqual(["BETTER_AUTH_SECRET", "STAFF_SESSION_SECRET"]);
    for (const value of Object.values(first)) expect(value.length).toBeGreaterThanOrEqual(64);
    expect(first.BETTER_AUTH_SECRET).not.toBe(first.STAFF_SESSION_SECRET);
    expect(first.BETTER_AUTH_SECRET).not.toBe(second.BETTER_AUTH_SECRET);
  });
});

describe("alta de una instancia sobre una base vacía", () => {
  it("corre las migraciones, carga los datos iniciales y una segunda corrida no cambia nada", async () => {
    // Base vacía: sin tablas.
    const [before] = await admin.query(
      "SELECT COUNT(*) AS total FROM information_schema.tables WHERE table_schema = ?",
      [DB_NAME],
    );
    expect(Number((before as { total: number }[])[0].total)).toBe(0);

    await runMigrations(dbUrl());
    const conn = await mysql.createConnection({ uri: dbUrl(), timezone: "Z" });
    const { db, pool } = createDb(dbUrl());
    try {
      const options = {
        locationName: "Sede Centro",
        businessName: "Negocio de Prueba",
        modules: ["bookings", "cms"],
      };
      const first = await seedInstance(db, options);
      expect(first.locationCreated).toBe(true);
      expect(first.permissionsApplied.sort()).toEqual([
        "audit.view",
        "bookings.cancel",
        "bookings.capacity",
        "bookings.create",
        "bookings.discount",
        "bookings.setup",
        "bookings.view",
        "catalog.manage",
        "catalog.web_pause",
        "consents.collect",
        "customers.edit",
        "customers.link_approve",
        "customers.merge",
        "customers.view",
        "devices.manage",
        "faq.manage",
        "legal.edit",
        "legal.publish",
        "media.manage",
        "promotions.manage",
        "settings.manage",
        "staff.manage",
        "web.manage",
      ]);

      expect(await sizeOf(conn, "roles")).toBe(7); // los cargó la migración
      expect(await sizeOf(conn, "locations")).toBe(1);
      const [settingsRows] = await conn.query(
        `SELECT \`key\`, JSON_EXTRACT(value, '$') AS value FROM \`${DB_NAME}\`.settings ORDER BY \`key\``,
      );
      expect((settingsRows as { key: string }[]).map((r) => r.key)).toEqual([
        "identity",
        "modules",
      ]);

      // Segunda corrida: ni sedes, ni roles, ni permisos, ni configuración nueva.
      const snapshot = async () => ({
        locations: await sizeOf(conn, "locations"),
        roles: await sizeOf(conn, "roles"),
        settings: await sizeOf(conn, "settings"),
        rolePermissions: await sizeOf(conn, "role_permissions"),
        audit: await sizeOf(conn, "audit_log"),
        migrations: await sizeOf(conn, "__drizzle_migrations"),
      });
      const afterFirst = await snapshot();
      await runMigrations(dbUrl());
      const second = await seedInstance(db, options);
      expect(second).toEqual({ locationCreated: false, permissionsApplied: [] });
      expect(await snapshot()).toEqual(afterFirst);
    } finally {
      await conn.end();
      await pool.end();
    }
  }, 60_000);

  it("el superadmin no lo crea el script: la app lo crea al arrancar, y la instancia queda lista para operar", async () => {
    const { db, pool } = createDb(dbUrl());
    try {
      const [roleRows] = await admin.query(
        `SELECT COUNT(*) AS total FROM \`${DB_NAME}\`.users WHERE is_superadmin = 1`,
      );
      expect(Number((roleRows as { total: number }[])[0].total)).toBe(0); // el script no lo creó
      // Al arrancar la app: instrumentation → ensureSuperadmin con las variables de entorno.
      expect(
        (
          await ensureSuperadmin(db, {
            SUPERADMIN_EMAIL: "root@ejemplo.com",
            SUPERADMIN_PASSWORD: "una-clave-larga-1",
          })
        ).status,
      ).toBe("created");
      expect(
        (
          await ensureSuperadmin(db, {
            SUPERADMIN_EMAIL: "root@ejemplo.com",
            SUPERADMIN_PASSWORD: "una-clave-larga-1",
          })
        ).status,
      ).toBe("exists");
      expect(await getEffectivePermissions(db, "01SINPERSONA00000000000000")).toEqual(new Map());
    } finally {
      await pool.end();
    }
  });

  it("rechaza módulos que no existen y una sede sin nombre, sin tocar nada", async () => {
    const { db, pool } = createDb(dbUrl());
    try {
      await expect(
        seedInstance(db, { locationName: "X", modules: ["inventado"] }),
      ).rejects.toBeInstanceOf(SetupError);
      await expect(seedInstance(db, { locationName: "  " })).rejects.toThrow(/nombre de la sede/);
    } finally {
      await pool.end();
    }
  });

  it("no crea otra sede si ya hay una, aunque se pida otro nombre", async () => {
    const { db, pool } = createDb(dbUrl());
    try {
      const result = await seedInstance(db, {
        locationName: "Otra Sede",
        modules: ["bookings", "cms"],
      });
      expect(result.locationCreated).toBe(false);
      const [rows] = await admin.query(`SELECT name FROM \`${DB_NAME}\`.locations`);
      expect((rows as { name: string }[]).map((r) => r.name)).toEqual(["Sede Centro"]);
    } finally {
      await pool.end();
    }
  });
});

describe("usuario de base de la app (D6)", () => {
  it("lee y escribe, pero no puede modificar ni borrar las tablas de dinero y de auditoría; se puede repetir", async (ctx) => {
    if (!canCreateUsers) ctx.skip();
    const options = {
      database: DB_NAME,
      user: "fj_app_test",
      password: "clave-de-la-app-1",
      host: "%",
    };
    await ensureAppDatabaseUser(admin, options);
    await ensureAppDatabaseUser(admin, { ...options, password: "clave-de-la-app-2" }); // segunda corrida: cambia la clave, no duplica

    const url = new URL(base.serverUrl);
    url.username = "fj_app_test";
    url.password = "clave-de-la-app-2";
    url.pathname = `/${DB_NAME}`;
    const app = await mysql.createConnection({ uri: url.toString(), timezone: "Z" });
    try {
      // Tablas comunes: lee, inserta, modifica y borra.
      await app.query(
        "INSERT INTO settings (id, scope, `key`, value, created_at, updated_at) VALUES ('01APPPRUEBA00000000000001', 'business', 'prueba', JSON_QUOTE('x'), NOW(3), NOW(3))",
      );
      await app.query("UPDATE settings SET value = JSON_QUOTE('y') WHERE `key` = 'prueba'");
      await app.query("DELETE FROM settings WHERE `key` = 'prueba'");
      // Auditoría: lee y agrega...
      await app.query(
        "INSERT INTO audit_log (id, actor_type, action, entity_type, created_at) VALUES ('01APPAUDIT000000000000001', 'system', 'prueba.x', 'x', NOW(3))",
      );
      await app.query("SELECT COUNT(*) FROM audit_log");
      // ...pero no la modifica ni la borra.
      // Etapa 4 (RS3): el libro de ventas está en la misma lista (solo se agrega).
      for (const table of APPEND_ONLY_TABLES) {
        const column = table === "audit_log" ? "action = 'otra'" : "updated_at = updated_at";
        await expect(
          app.query(`UPDATE \`${table}\` SET ${column} WHERE 1 = 1`),
        ).rejects.toMatchObject({ code: "ER_TABLEACCESS_DENIED_ERROR" });
        await expect(app.query(`DELETE FROM \`${table}\``)).rejects.toMatchObject({
          code: "ER_TABLEACCESS_DENIED_ERROR",
        });
      }
      // Evidencia (K15): la modifica, pero no la borra.
      for (const table of NO_DELETE_TABLES) {
        await app.query(`UPDATE \`${table}\` SET updated_at = updated_at WHERE 1 = 0`);
        await expect(app.query(`DELETE FROM \`${table}\` WHERE 1 = 0`)).rejects.toMatchObject({
          code: "ER_TABLEACCESS_DENIED_ERROR",
        });
      }
      // Tampoco puede cambiar el esquema.
      await expect(app.query("CREATE TABLE intruso (id INT)")).rejects.toMatchObject({
        code: "ER_TABLEACCESS_DENIED_ERROR",
      });
      await expect(app.query("DROP TABLE audit_log")).rejects.toMatchObject({
        code: "ER_TABLEACCESS_DENIED_ERROR",
      });
    } finally {
      await app.end();
    }
  }, 60_000);
});
