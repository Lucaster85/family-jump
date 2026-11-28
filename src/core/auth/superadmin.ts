import { eq } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import type { Database } from "../db/client";
import { withTransaction } from "../db/transaction";
import { accounts, users } from "../db/schema";
import { nowUtc } from "../dates";
import { newId } from "../ids";
import { CUSTOMER_PASSWORD_MIN_LENGTH } from "./config";

export type EnsureSuperadminResult =
  | { status: "created"; userId: string }
  | { status: "exists" }
  | { status: "not-configured" }
  | { status: "weak-password" }
  /** Ya hay una cuenta con ese email: NO se la convierte en superadmin. */
  | { status: "email-taken" };

/**
 * Crea el superadmin a partir de `SUPERADMIN_EMAIL` y `SUPERADMIN_PASSWORD`, **solo si todavía no
 * hay ningún superadmin** (U2). Si ya existe, las variables no cambian nada: cambiarlas después
 * no cambia su contraseña (D13). Su cambio obligatorio de contraseña y su segundo factor llegan en P15.
 */
export async function ensureSuperadmin(
  db: Database,
  env: { SUPERADMIN_EMAIL?: string; SUPERADMIN_PASSWORD?: string },
): Promise<EnsureSuperadminResult> {
  if (!env.SUPERADMIN_EMAIL || !env.SUPERADMIN_PASSWORD) return { status: "not-configured" };

  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.isSuperadmin, true))
    .limit(1);
  if (existing) return { status: "exists" };

  if (env.SUPERADMIN_PASSWORD.length < CUSTOMER_PASSWORD_MIN_LENGTH)
    return { status: "weak-password" };

  const email = env.SUPERADMIN_EMAIL.trim().toLowerCase();
  const [sameEmail] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  if (sameEmail) return { status: "email-taken" };

  const userId = newId();
  const passwordHash = await hashPassword(env.SUPERADMIN_PASSWORD);
  const now = nowUtc();
  await withTransaction(
    async (tx) => {
      await tx.insert(users).values({
        id: userId,
        name: "Superadmin",
        email,
        emailVerified: true,
        isSuperadmin: true,
        status: "active",
        // Cambia la contraseña de las variables de entorno en su primer ingreso (D13).
        mustChangePassword: true,
        createdAt: now,
        updatedAt: now,
      });
      await tx.insert(accounts).values({
        id: newId(),
        accountId: userId,
        providerId: "credential",
        userId,
        password: passwordHash,
        createdAt: now,
        updatedAt: now,
      });
    },
    { db },
  );
  return { status: "created", userId };
}
