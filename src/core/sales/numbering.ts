import { eq, sql } from "drizzle-orm";
import type { DbExecutor } from "../db/client";
import { numberSequences } from "../db/schema";
import { newId } from "../ids";

/**
 * Numeración de documentos (plan de la etapa 4, sección 4.4; `09`, 1): correlativa y **sin huecos**.
 * Bloquea la fila de la numeración (`FOR UPDATE`) dentro de la transacción del documento: si la
 * transacción se corta, el número no se usa. Dos numeraciones: `sale` y `credit`.
 */
export type NumberScope = "sale" | "credit";

export async function nextNumber(db: DbExecutor, scope: NumberScope): Promise<number> {
  // Un solo paso que toma la fila en exclusiva: la crea con 1 la primera vez o le suma 1. Así dos
  // ventas a la vez nunca leen el mismo número (la segunda espera a que la primera termine).
  await db
    .insert(numberSequences)
    .values({ id: newId(), scope, lastNumber: 1 })
    .onDuplicateKeyUpdate({ set: { lastNumber: sql`${numberSequences.lastNumber} + 1` } });
  const [row] = await db
    .select({ lastNumber: numberSequences.lastNumber })
    .from(numberSequences)
    .where(eq(numberSequences.scope, scope))
    .limit(1)
    .for("update");
  return row.lastNumber;
}
