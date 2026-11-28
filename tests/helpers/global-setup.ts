import path from "node:path";
import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import mysql from "mysql2/promise";
import { parseTestDatabaseUrl } from "./test-database";

/**
 * Se corre una vez antes de las pruebas de integración: recrea la base de pruebas desde cero
 * y le aplica TODAS las migraciones. Así la suite prueba el mismo esquema que va a producción.
 */
export default async function setup() {
  const { serverUrl, url, name } = parseTestDatabaseUrl(process.env.TEST_DATABASE_URL);

  const server = await mysql.createConnection({ uri: serverUrl });
  try {
    await server.query(`DROP DATABASE IF EXISTS \`${name}\``);
    await server.query(
      `CREATE DATABASE \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`,
    );
  } finally {
    await server.end();
  }

  const connection = await mysql.createConnection({ uri: url, timezone: "Z", charset: "utf8mb4" });
  try {
    await migrate(drizzle(connection), {
      migrationsFolder: path.join(process.cwd(), "drizzle"),
    });
  } finally {
    await connection.end();
  }
}
