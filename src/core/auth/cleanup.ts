import { and, eq, inArray, isNotNull, like, lt, notInArray, or } from "drizzle-orm";
import type { Database } from "../db/client";
import { accounts, sessions, staffMembers, users, verifications } from "../db/schema";
import { withTransaction } from "../db/transaction";
import { nowUtc } from "../dates";

/** Una cuenta que nunca verificó su email se borra pasada esta edad (el código vale 10 minutos). */
export const UNVERIFIED_MAX_AGE_MS = 60 * 60_000;

/**
 * Borra las cuentas de clientes que se registraron y nunca verificaron su email, con todo lo suyo
 * (cuentas de ingreso, sesiones y códigos). Evita que alguien "ocupe" el email de otra persona para
 * impedirle entrar con Google: la librería no enlaza Google a una cuenta sin verificar. Nunca toca
 * cuentas verificadas, al superadmin ni a personas del personal. Se puede correr dos veces sin daño.
 */
export async function cleanupUnverifiedUsers(db: Database, now: Date = nowUtc()): Promise<number> {
  const limit = new Date(now.getTime() - UNVERIFIED_MAX_AGE_MS);
  return withTransaction(
    async (tx) => {
      const staffUserIds = (
        await tx
          .select({ userId: staffMembers.userId })
          .from(staffMembers)
          .where(isNotNull(staffMembers.userId))
      ).map((row) => row.userId as string);
      const candidates = await tx
        .select({ id: users.id, email: users.email })
        .from(users)
        .where(
          and(
            eq(users.emailVerified, false),
            eq(users.isSuperadmin, false),
            lt(users.createdAt, limit),
            staffUserIds.length ? notInArray(users.id, staffUserIds) : undefined,
          ),
        );
      if (candidates.length === 0) return 0;
      const ids = candidates.map((c) => c.id);
      await tx.delete(sessions).where(inArray(sessions.userId, ids));
      await tx.delete(accounts).where(inArray(accounts.userId, ids));
      // Los códigos de verificación se guardan con el tipo y el email en el identificador (`…-<email>`).
      const escapeLike = (value: string) => value.replace(/[\\%_]/g, (char) => `\\${char}`);
      await tx
        .delete(verifications)
        .where(
          or(...candidates.map((c) => like(verifications.identifier, `%${escapeLike(c.email)}`))),
        );
      await tx.delete(users).where(inArray(users.id, ids));
      return ids.length;
    },
    { db },
  );
}
