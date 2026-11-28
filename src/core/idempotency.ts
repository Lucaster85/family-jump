import { and, eq } from "drizzle-orm";
import type { Transaction } from "./db/client";
import { idempotencyKeys } from "./db/schema";
import { nowUtc } from "./dates";

export type IdempotentOutcome<T> =
  { replayed: false; value: T } | { replayed: true; value: unknown } | { conflict: true };

/**
 * Ejecuta `fn` una sola vez por clave (D16). Va ADENTRO de la transacción de la acción: la fila de
 * la clave, el trabajo y el resultado guardado se confirman juntos o ninguno. Si dos pedidos con la
 * misma clave llegan a la vez, el segundo espera al primero y devuelve su resultado.
 * Una clave solo sirve para la persona que la usó la primera vez.
 */
export async function runOnce<T>(
  tx: Transaction,
  params: { key: string; action: string; actor: string | null },
  fn: () => Promise<T>,
): Promise<IdempotentOutcome<T>> {
  const [inserted] = await tx.insert(idempotencyKeys).ignore().values({
    key: params.key,
    action: params.action,
    actor: params.actor,
    result: null,
    createdAt: nowUtc(),
  });
  const created = (inserted as unknown as { affectedRows: number }).affectedRows > 0;

  if (!created) {
    const [existing] = await tx
      .select()
      .from(idempotencyKeys)
      .where(and(eq(idempotencyKeys.key, params.key), eq(idempotencyKeys.action, params.action)))
      .limit(1);
    if (!existing || (existing.actor ?? null) !== (params.actor ?? null)) return { conflict: true };
    return { replayed: true, value: existing.result };
  }

  const value = await fn();
  await tx
    .update(idempotencyKeys)
    .set({ result: value as unknown })
    .where(and(eq(idempotencyKeys.key, params.key), eq(idempotencyKeys.action, params.action)));
  return { replayed: false, value };
}
