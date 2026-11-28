import type { z } from "zod";
import type { DbExecutor } from "../db/client";

export interface JobContext {
  db: DbExecutor;
  jobId: string;
  attempt: number;
  now: Date;
}

interface RegisteredHandler {
  schema: z.ZodType;
  handler: (payload: never, context: JobContext) => Promise<void>;
}

const handlers = new Map<string, RegisteredHandler>();

/**
 * Registra el manejador de un tipo de tarea, con el esquema que valida su `payload`.
 * Las tareas tienen que poder correr dos veces sin daño: se reintentan y un corte puede repetirlas.
 */
export function registerJobHandler<S extends z.ZodType>(
  type: string,
  schema: S,
  handler: (payload: z.infer<S>, context: JobContext) => Promise<void>,
): void {
  handlers.set(type, { schema, handler: handler as RegisteredHandler["handler"] });
}

export function getJobHandler(type: string): RegisteredHandler | undefined {
  return handlers.get(type);
}

/** Solo para las pruebas. */
export function clearJobHandlers(): void {
  handlers.clear();
}
