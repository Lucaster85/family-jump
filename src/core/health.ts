import { eq } from "drizzle-orm";
import type { Database } from "./db/client";
import { serviceHeartbeats } from "./db/schema";
import { countPendingMigrations, type QueryRunner } from "./db/migrations-status";
import { nowUtc } from "./dates";

/** El worker tiene que dar señales al menos cada 5 minutos. */
export const WORKER_MAX_SILENCE_MS = 5 * 60_000;

export type HealthProblem = "database" | "migrations" | "worker";

export interface HealthReport {
  ok: boolean;
  problems: HealthProblem[];
}

/** Anota que un servicio está vivo. */
export async function recordHeartbeat(
  db: Database,
  service: string,
  now: Date = nowUtc(),
): Promise<void> {
  await db
    .insert(serviceHeartbeats)
    .values({ service, lastSeenAt: now })
    .onDuplicateKeyUpdate({ set: { lastSeenAt: now } });
}

/**
 * Salud de la instalación: responde mal si la base no contesta, si hay migraciones pendientes o si el
 * worker no dio señales en 5 minutos (en `local` no se exige el worker). No devuelve datos.
 */
export async function checkHealth(
  deps: { db: Database; runner: QueryRunner; requireWorker: boolean; migrationsDir?: string },
  now: Date = nowUtc(),
): Promise<HealthReport> {
  const problems: HealthProblem[] = [];
  try {
    if ((await countPendingMigrations(deps.runner, deps.migrationsDir)) > 0)
      problems.push("migrations");
  } catch {
    return { ok: false, problems: ["database"] };
  }
  if (deps.requireWorker) {
    try {
      const [beat] = await deps.db
        .select()
        .from(serviceHeartbeats)
        .where(eq(serviceHeartbeats.service, "worker"))
        .limit(1);
      if (!beat || now.getTime() - beat.lastSeenAt.getTime() > WORKER_MAX_SILENCE_MS)
        problems.push("worker");
    } catch {
      return { ok: false, problems: ["database"] };
    }
  }
  return { ok: problems.length === 0, problems };
}
