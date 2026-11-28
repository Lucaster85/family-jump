import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Quién está actuando, para que la capa de datos complete `created_by` y `updated_by` (U9).
 * Ninguna acción escribe esas columnas a mano: `defineAction` establece el actor y las columnas
 * de auditoría lo leen. Sin actor (una tarea, un aviso de pago, una migración) queda vacío:
 * "el sistema".
 */
const storage = new AsyncLocalStorage<{ actorId: string | null }>();

/** Corre `fn` con este actor (id de la persona del personal o del usuario). */
export function runAs<T>(actorId: string | null, fn: () => Promise<T>): Promise<T> {
  return storage.run({ actorId }, fn);
}

/** Id de quien actúa ahora, o `null` si es el sistema. */
export function currentActorId(): string | null {
  return storage.getStore()?.actorId ?? null;
}
