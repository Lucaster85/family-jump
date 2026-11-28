import { getDb, type Database, type Transaction } from "./client";

/** Errores de MySQL que justifican reintentar la transacción completa. */
const RETRYABLE_ERRNO = new Set([1213 /* deadlock */, 1205 /* lock wait timeout */]);
const MAX_ATTEMPTS = 3;

function isRetryable(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; current && depth < 5; depth++) {
    const errno = (current as { errno?: number }).errno;
    if (typeof errno === "number" && RETRYABLE_ERRNO.has(errno)) return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

/**
 * La ÚNICA forma de abrir una transacción (lo controla una regla de lint).
 * Si la base detecta un bloqueo cruzado, la reintenta hasta tres veces. Adentro **no se llama a
 * ningún servicio externo** (pagos, facturación, impresión, email, almacenamiento): los efectos
 * se encolan con `enqueue`, que acepta la transacción.
 */
export async function withTransaction<T>(
  fn: (tx: Transaction) => Promise<T>,
  options: { db?: Database } = {},
): Promise<T> {
  const db = options.db ?? getDb();
  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      return await db.transaction(fn);
    } catch (error) {
      lastError = error;
      if (!isRetryable(error) || attempt === MAX_ATTEMPTS) throw error;
    }
  }
  throw lastError;
}
