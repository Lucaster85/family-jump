import { createDb } from "../../src/core/db/client";
import { parseTestDatabaseUrl } from "./test-database";

/** Conexión a la base de pruebas (una por archivo de pruebas). */
export function createTestDb() {
  const { url } = parseTestDatabaseUrl(process.env.TEST_DATABASE_URL);
  return createDb(url);
}

type TestDb = ReturnType<typeof createTestDb>;

/** Vacía todas las tablas del esquema (menos la de migraciones). Se llama entre pruebas. */
export async function truncateAll({ pool }: TestDb): Promise<void> {
  const connection = await pool.getConnection();
  try {
    const [rows] = await connection.query(
      "SELECT table_name AS name FROM information_schema.tables " +
        "WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE' AND table_name <> '__drizzle_migrations'",
    );
    await connection.query("SET FOREIGN_KEY_CHECKS = 0");
    for (const row of rows as { name: string }[]) {
      await connection.query(`TRUNCATE TABLE \`${row.name}\``);
    }
    await connection.query("SET FOREIGN_KEY_CHECKS = 1");
  } finally {
    connection.release();
  }
}
