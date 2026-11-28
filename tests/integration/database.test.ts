import { drizzle } from "drizzle-orm/mysql2";
import { sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { newId } from "../../src/core/ids";
import { fromDbMoney, toDbMoney } from "../../src/core/money";
import { createTestDb } from "../helpers/db";

const testDb = createTestDb();

afterAll(async () => {
  await testDb.pool.end();
});

describe("base de pruebas", () => {
  it("se armó corriendo las migraciones", async () => {
    const [rows] = await testDb.pool.query("SELECT COUNT(*) AS total FROM __drizzle_migrations");
    expect((rows as { total: number }[])[0].total).toBeGreaterThan(0);
  });

  it("usa utf8mb4 con la comparación que pide el proyecto", async () => {
    const [rows] = await testDb.pool.query(
      "SELECT @@character_set_database AS charset, @@collation_database AS collation",
    );
    expect((rows as { charset: string; collation: string }[])[0]).toEqual({
      charset: "utf8mb4",
      collation: "utf8mb4_0900_ai_ci",
    });
  });

  it("inserta y lee una fila con ULID, monto exacto y fecha en UTC", async () => {
    // Tabla temporal con los mismos tipos que usan las tablas reales (src/core/db/columns.ts).
    // Vive solo en esta conexión: no deja nada en la base.
    const connection = await testDb.pool.getConnection();
    try {
      const db = drizzle(connection);
      await db.execute(sql`
        CREATE TEMPORARY TABLE example_rows (
          id char(26) character set ascii collate ascii_bin NOT NULL PRIMARY KEY,
          name varchar(50) NOT NULL,
          amount decimal(12,2) NOT NULL,
          created_at datetime(3) NOT NULL
        )`);

      const id = newId();
      const createdAt = new Date("2026-03-16T01:00:00.123Z");
      await db.execute(
        sql`INSERT INTO example_rows (id, name, amount, created_at)
            VALUES (${id}, ${"Pelotero ñandú"}, ${toDbMoney("1234.5")}, ${createdAt})`,
      );

      const [rows] = await connection.query("SELECT * FROM example_rows WHERE id = ?", [id]);
      const row = (rows as Record<string, unknown>[])[0];
      expect(row.id).toBe(id);
      expect(row.name).toBe("Pelotero ñandú");
      expect(row.amount).toBe("1234.50"); // texto, nunca number
      expect(fromDbMoney(row.amount as string).toFixed(2)).toBe("1234.50");
      expect((row.created_at as Date).toISOString()).toBe("2026-03-16T01:00:00.123Z");
    } finally {
      connection.release();
    }
  });

  it("compara los ULID de forma binaria (distingue mayúsculas)", async () => {
    const [rows] = await testDb.pool.query(
      "SELECT CAST('abc' AS CHAR(26) CHARACTER SET ascii) COLLATE ascii_bin = CAST('ABC' AS CHAR(26) CHARACTER SET ascii) COLLATE ascii_bin AS same",
    );
    expect(Number((rows as { same: number }[])[0].same)).toBe(0);
  });
});
