import { readFileSync } from "node:fs";
import path from "node:path";

/** Lo mínimo que se necesita de una conexión para consultar el estado de las migraciones. */
export interface QueryRunner {
  query(sql: string): Promise<[unknown, unknown?]>;
}

export const DEFAULT_MIGRATIONS_DIR = path.join(process.cwd(), "drizzle");

/** Marcas de tiempo (`when`) de todas las migraciones versionadas en el repositorio. */
export function readJournalTimestamps(migrationsDir = DEFAULT_MIGRATIONS_DIR): number[] {
  const journal = JSON.parse(
    readFileSync(path.join(migrationsDir, "meta", "_journal.json"), "utf8"),
  ) as { entries: { when: number }[] };
  return journal.entries.map((entry) => Number(entry.when));
}

/**
 * Cuántas migraciones versionadas todavía no se aplicaron a la base.
 * Drizzle guarda en `__drizzle_migrations.created_at` la marca de tiempo de cada una.
 */
export async function countPendingMigrations(
  runner: QueryRunner,
  migrationsDir = DEFAULT_MIGRATIONS_DIR,
): Promise<number> {
  const timestamps = readJournalTimestamps(migrationsDir);
  let last = -1;
  try {
    const [rows] = await runner.query("SELECT MAX(created_at) AS last FROM __drizzle_migrations");
    const value = (rows as { last: string | number | null }[])[0]?.last;
    if (value !== null && value !== undefined) last = Number(value);
  } catch (error) {
    // La tabla de migraciones todavía no existe: están todas pendientes.
    if ((error as { code?: string }).code !== "ER_NO_SUCH_TABLE") throw error;
  }
  return timestamps.filter((when) => when > last).length;
}

/** Espera (sin tirar error) a que no queden migraciones pendientes. Para el servicio `worker`. */
export async function waitForSchema(
  runner: QueryRunner,
  options: {
    intervalMs?: number;
    log?: (message: string) => void;
    migrationsDir?: string;
    sleep?: (ms: number) => Promise<void>;
  } = {},
): Promise<void> {
  const {
    intervalMs = 5000,
    log = console.log,
    migrationsDir,
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  } = options;
  for (;;) {
    try {
      const pending = await countPendingMigrations(runner, migrationsDir);
      if (pending === 0) return;
      log(`Esperando migraciones pendientes (${pending})...`);
    } catch (error) {
      log(`Esperando la base de datos: ${error instanceof Error ? error.message : String(error)}`);
    }
    await sleep(intervalMs);
  }
}
