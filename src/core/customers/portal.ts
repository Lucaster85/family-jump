import { and, eq, isNull } from "drizzle-orm";
import type { DbExecutor } from "../db/client";
import { customers, users } from "../db/schema";

/**
 * Portal del cliente (plan de la etapa 2, paso C5): autoriza **por pertenencia**. Toda consulta y toda
 * acción del portal resuelve PRIMERO la ficha de la cuenta de la sesión y filtra por ella. Un
 * identificador de otra familia se trata igual que uno que no existe.
 */

/** La ficha de una cuenta, o `null` si todavía no la completó. */
export async function findMyCustomer(db: DbExecutor, userId: string) {
  const [row] = await db
    .select()
    .from(customers)
    .where(
      and(
        eq(customers.userId, userId),
        isNull(customers.mergedIntoId),
        isNull(customers.archivedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

/** El email y el nombre de la cuenta (verificados por el ingreso). */
export async function accountOf(db: DbExecutor, userId: string) {
  const [row] = await db
    .select({ email: users.email, name: users.name })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return row ?? null;
}

/** "Ana María Pérez" → nombre "Ana María", apellido "Pérez" (para prellenar el formulario). */
export function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { firstName: parts[0] ?? "", lastName: "" };
  return { firstName: parts.slice(0, -1).join(" "), lastName: parts.at(-1)! };
}
