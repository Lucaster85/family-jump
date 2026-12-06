import { and, asc, eq, inArray, lt, lte } from "drizzle-orm";
import type { Database } from "../db/client";
import { withTransaction } from "../db/transaction";
import { jobs } from "../db/schema";
import { nowUtc } from "../dates";
import { reportError } from "../observability/sentry";
import { enqueue } from "./enqueue";
import { getJobHandler } from "./registry";

/** Espera creciente entre reintentos: 1 min, 5 min, 15 min, 1 h, 6 h. */
export const RETRY_DELAYS_MS = [60_000, 300_000, 900_000, 3_600_000, 21_600_000];

/** Una tarea `running` hace más de esto vuelve a `pending`. */
export const STUCK_AFTER_MS = 10 * 60_000;

/** Las tareas `done` se conservan este tiempo. */
export const DONE_RETENTION_MS = 14 * 24 * 3_600_000;

export interface ScheduledTask {
  type: string;
  everyMs: number;
}

/** Tareas programadas: tipo e intervalo. El worker las encola con una clave que incluye el horario. */
export const SCHEDULED_TASKS: ScheduledTask[] = [
  { type: "jobs.cleanup", everyMs: 3_600_000 },
  { type: "idempotency_keys.cleanup", everyMs: 24 * 3_600_000 },
  { type: "rate_limits.cleanup", everyMs: 3_600_000 },
  { type: "system.heartbeat", everyMs: 60_000 },
  { type: "users.cleanup_unverified", everyMs: 15 * 60_000 },
  // Reservas (etapa 4, RS2): completa el horizonte de franjas de cada sede.
  { type: "slots.sync_daily", everyMs: 24 * 3_600_000 },
  // Reservas (etapa 4, RS4): retenciones vencidas y control del aforo.
  { type: "bookings.expire_holds", everyMs: 60_000 },
  { type: "bookings.check_occupancy", everyMs: 24 * 3_600_000 },
];

export function retryDelayMs(attempt: number): number {
  return RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length) - 1];
}

export type ClaimedJob = typeof jobs.$inferSelect;

/**
 * Toma la próxima tarea lista, con bloqueo de fila salteando las ya tomadas: dos workers nunca
 * ejecutan la misma. Una por vez.
 */
export async function claimNextJob(
  db: Database,
  workerId: string,
  now: Date = nowUtc(),
): Promise<ClaimedJob | null> {
  return withTransaction(
    async (tx) => {
      const [candidate] = await tx
        .select()
        .from(jobs)
        .where(and(inArray(jobs.status, ["pending", "failed"]), lte(jobs.runAt, now)))
        .orderBy(asc(jobs.runAt))
        .limit(1)
        .for("update", { skipLocked: true });
      if (!candidate) return null;

      const attempts = candidate.attempts + 1;
      await tx
        .update(jobs)
        .set({ status: "running", attempts, lockedAt: now, lockedBy: workerId, updatedAt: now })
        .where(eq(jobs.id, candidate.id));
      return { ...candidate, status: "running", attempts, lockedAt: now, lockedBy: workerId };
    },
    { db },
  );
}

/** Ejecuta una tarea ya tomada y deja su estado: `done`, reintento o `dead`. */
export async function runJob(
  db: Database,
  job: ClaimedJob,
  now: () => Date = nowUtc,
): Promise<void> {
  try {
    const registered = getJobHandler(job.type);
    if (!registered) throw new Error(`No hay manejador para la tarea "${job.type}"`);
    const payload = registered.schema.parse(job.payload);
    await registered.handler(payload as never, {
      db,
      jobId: job.id,
      attempt: job.attempts,
      now: now(),
    });
    await db
      .update(jobs)
      .set({ status: "done", lockedAt: null, lockedBy: null, lastError: null, updatedAt: now() })
      .where(eq(jobs.id, job.id));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const failedAt = now();
    const exhausted = job.attempts >= job.maxAttempts;
    await db
      .update(jobs)
      .set({
        status: exhausted ? "dead" : "failed",
        runAt: exhausted ? job.runAt : new Date(failedAt.getTime() + retryDelayMs(job.attempts)),
        lockedAt: null,
        lockedBy: null,
        lastError: message.slice(0, 4000),
        updatedAt: failedAt,
      })
      .where(eq(jobs.id, job.id));
    if (exhausted) {
      console.error(`Tarea ${job.type} (${job.id}) agotó sus intentos: ${message}`);
      // Las tareas que quedan `dead` llegan al registro de errores (sin su contenido: solo el tipo).
      reportError(new Error(`La tarea ${job.type} quedó dead`), { jobType: job.type });
    }
  }
}

/** Devuelve a `pending` las tareas que llevan demasiado tiempo `running` (un worker que se cayó). */
export async function recoverStuckJobs(db: Database, now: Date = nowUtc()): Promise<number> {
  const limit = new Date(now.getTime() - STUCK_AFTER_MS);
  const [result] = await db
    .update(jobs)
    .set({ status: "pending", lockedAt: null, lockedBy: null, updatedAt: now })
    .where(and(eq(jobs.status, "running"), lt(jobs.lockedAt, limit)));
  return (result as unknown as { affectedRows: number }).affectedRows;
}

/** Encola las tareas programadas con una clave que incluye el horario: no se duplican. */
export async function enqueueScheduledTasks(
  db: Database,
  now: Date = nowUtc(),
  tasks: ScheduledTask[] = SCHEDULED_TASKS,
): Promise<void> {
  for (const task of tasks) {
    const slot = Math.floor(now.getTime() / task.everyMs);
    await enqueue(db, task.type, {}, { dedupeKey: `${task.type}:${slot}` });
  }
}

export interface WorkerOptions {
  workerId: string;
  /** Cuando se aborta, el worker termina la tarea en curso y sale. */
  signal: AbortSignal;
  pollIntervalMs?: number;
  log?: (message: string) => void;
}

/** Ciclo del worker: recupera tareas trabadas, encola las programadas y procesa de a una. */
export async function runWorker(db: Database, options: WorkerOptions): Promise<void> {
  const { workerId, signal, pollIntervalMs = 2000, log = console.log } = options;
  let lastHousekeeping = 0;

  while (!signal.aborted) {
    const now = nowUtc();
    if (now.getTime() - lastHousekeeping > 30_000) {
      lastHousekeeping = now.getTime();
      try {
        const recovered = await recoverStuckJobs(db, now);
        if (recovered > 0) log(`Se recuperaron ${recovered} tareas trabadas.`);
        await enqueueScheduledTasks(db, now);
      } catch (error) {
        log(
          `Error en el mantenimiento de la cola: ${error instanceof Error ? error.message : error}`,
        );
      }
    }

    let job: ClaimedJob | null = null;
    try {
      job = await claimNextJob(db, workerId);
    } catch (error) {
      log(`Error al tomar una tarea: ${error instanceof Error ? error.message : error}`);
    }

    if (job) {
      await runJob(db, job);
      continue;
    }
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, pollIntervalMs);
      signal.addEventListener(
        "abort",
        () => {
          clearTimeout(timer);
          resolve();
        },
        { once: true },
      );
    });
  }
}
