import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import mysql from "mysql2/promise";
import { getEnv } from "../src/core/env";

// Aplica las migraciones versionadas de ./drizzle con la conexión del dueño del esquema.
// Es el único camino para cambiar la base: nunca se usa `push`.
async function main() {
  const connection = await mysql.createConnection({
    uri: getEnv().MIGRATION_DATABASE_URL,
    timezone: "Z",
    charset: "utf8mb4",
  });
  try {
    await migrate(drizzle(connection), { migrationsFolder: "./drizzle" });
    console.log("Migraciones aplicadas.");
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
