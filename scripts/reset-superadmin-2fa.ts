import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import { twoFactors, users } from "../src/core/db/schema";
import { getEnv } from "../src/core/env";

// Reinicia el segundo factor del superadmin. Es la ÚNICA forma de hacerlo: nadie puede desde la
// aplicación. El superadmin lo configura de nuevo en su próximo ingreso. Se corre en el servidor:
//   npm run superadmin:reset-2fa
async function main() {
  const connection = await mysql.createConnection({
    uri: getEnv().MIGRATION_DATABASE_URL,
    timezone: "Z",
  });
  try {
    const db = drizzle(connection);
    const [root] = await db
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(eq(users.isSuperadmin, true))
      .limit(1);
    if (!root) {
      console.error("No hay ningún superadmin.");
      process.exitCode = 1;
      return;
    }
    await db.delete(twoFactors).where(eq(twoFactors.userId, root.id));
    console.log(`Segundo factor reiniciado para ${root.email}. Lo configura de nuevo al ingresar.`);
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
