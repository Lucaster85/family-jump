import { eq } from "drizzle-orm";
import type { DbExecutor } from "../db/client";
import { jobs } from "../db/schema";
import { nowUtc } from "../dates";
import { newId } from "../ids";
import { getJobHandler } from "./registry";

export interface EnqueueOptions {
  /** Cuándo puede correr. Por defecto, ya. */
  runAt?: Date;
  /** Una tarea con la misma clave no se encola dos veces. */
  dedupeKey?: string;
  maxAttempts?: number;
}

export interface EnqueueResult {
  /** `false` si ya existía una tarea con la misma clave. */
  enqueued: boolean;
  id: string | null;
}

export class JobPayloadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "JobPayloadError";
  }
}

/**
 * Encola una tarea. Acepta una transacción para encolar junto con el cambio que la origina:
 * si la transacción se deshace, la tarea tampoco queda.
 */
export async function enqueue(
  executor: DbExecutor,
  type: string,
  payload: unknown,
  options: EnqueueOptions = {},
): Promise<EnqueueResult> {
  const registered = getJobHandler(type);
  let validPayload = payload;
  if (registered) {
    const parsed = registered.schema.safeParse(payload);
    if (!parsed.success) {
      throw new JobPayloadError(
        `Payload inválido para la tarea "${type}": ${parsed.error.message}`,
      );
    }
    validPayload = parsed.data;
  }

  const id = newId();
  const now = nowUtc();
  // INSERT IGNORE sobre la clave única: dos pedidos con la misma clave no crean dos tareas.
  const [result] = await executor
    .insert(jobs)
    .ignore()
    .values({
      id,
      type,
      payload: validPayload,
      runAt: options.runAt ?? now,
      maxAttempts: options.maxAttempts ?? 5,
      dedupeKey: options.dedupeKey ?? null,
      createdAt: now,
      updatedAt: now,
    });

  const inserted = (result as unknown as { affectedRows: number }).affectedRows > 0;
  return { enqueued: inserted, id: inserted ? id : null };
}

/** Busca una tarea por su identificador (para las pruebas y el diagnóstico). */
export async function findJob(executor: DbExecutor, id: string) {
  const [job] = await executor.select().from(jobs).where(eq(jobs.id, id)).limit(1);
  return job ?? null;
}
