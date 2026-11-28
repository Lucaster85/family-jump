import mysql from "mysql2/promise";
import { parseTestDatabaseUrl } from "./test-database";

/**
 * En las pruebas de punta a punta no corre el worker: el código de verificación que "enviaría"
 * el email se lee del trabajo encolado en la base de pruebas (aún sin procesar).
 */
export async function latestEmailCode(recipient: string): Promise<string> {
  const { url } = parseTestDatabaseUrl(process.env.TEST_DATABASE_URL);
  const connection = await mysql.createConnection({ uri: url });
  try {
    for (let attempt = 0; attempt < 20; attempt++) {
      const [rows] = await connection.query(
        "SELECT payload FROM jobs WHERE type = 'email.send' ORDER BY created_at DESC, id DESC",
      );
      for (const row of rows as { payload: { to?: string; data?: { code?: string } } }[]) {
        if (row.payload.to === recipient && row.payload.data?.code) return row.payload.data.code;
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    throw new Error(`No se encontró un código de email para ${recipient}`);
  } finally {
    await connection.end();
  }
}
