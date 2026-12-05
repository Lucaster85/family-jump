import mysql from "mysql2/promise";
import { decryptSecret } from "../../src/core/staff-auth/crypto";
import { totpCode, totpStep } from "../../src/core/staff-auth/totp";
import { parseTestDatabaseUrl } from "./test-database";

/**
 * Un código del segundo factor de una persona que todavía no se haya usado (un código no se reutiliza):
 * el paso de tiempo actual o, si ya se usó, el siguiente. Nunca el anterior: si el reloj cruza el límite
 * de 30 segundos antes de enviarlo, queda fuera de la tolerancia ("El código no es correcto"). Pasó al
 * correr la suite completa al cerrar la etapa 3.
 */
export async function freshTotpFor(email: string): Promise<string> {
  const { url } = parseTestDatabaseUrl(process.env.TEST_DATABASE_URL);
  const connection = await mysql.createConnection({ uri: url });
  try {
    const [rows] = await connection.query(
      "SELECT t.secret_encrypted AS secret, t.last_used_step AS last FROM two_factors t JOIN users u ON u.id = t.user_id WHERE u.email = ?",
      [email],
    );
    const row = (rows as { secret: string; last: string | null }[])[0];
    if (!row) throw new Error(`${email} no tiene segundo factor configurado`);
    const secret = decryptSecret(row.secret, process.env.STAFF_SESSION_SECRET!);
    const last = row.last === null ? -Infinity : Number(row.last);
    const now = totpStep(new Date());
    for (const step of [now, now + 1]) {
      if (step > last) return totpCode(secret, step);
    }
    // Todos los pasos de la tolerancia ya se usaron: se espera al siguiente.
    await new Promise((resolve) => setTimeout(resolve, 31_000));
    return freshTotpFor(email);
  } finally {
    await connection.end();
  }
}
