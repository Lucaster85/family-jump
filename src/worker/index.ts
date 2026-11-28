import { hostname } from "node:os";
import mysql from "mysql2/promise";
import { createDb } from "../core/db/client";
import { waitForSchema } from "../core/db/migrations-status";
import { getEnv } from "../core/env";
import { registerCoreJobHandlers, runWorker } from "../core/jobs";
import { initErrorReporting, reportError } from "../core/observability/sentry";
import "../modules/_shared/importers";

// Entrada del servicio `worker`: espera a que el esquema esté al día y procesa la cola de tareas.
// Al recibir la señal de apagado termina la tarea en curso y sale.
async function main() {
  const { DATABASE_URL, SENTRY_DSN, APP_ENV } = getEnv();
  initErrorReporting({ dsn: SENTRY_DSN, environment: APP_ENV, service: "worker" });
  const checker = await mysql.createConnection({ uri: DATABASE_URL, timezone: "Z" });
  await waitForSchema(checker);
  await checker.end();

  const { db, pool } = createDb(DATABASE_URL);
  registerCoreJobHandlers();

  const controller = new AbortController();
  const stop = () => controller.abort();
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);

  const workerId = `${hostname()}:${process.pid}`.slice(0, 60);
  console.log(`Worker ${workerId} listo: el esquema está al día.`);
  await runWorker(db, { workerId, signal: controller.signal });

  await pool.end();
  console.log("Worker detenido.");
}

main().catch((error) => {
  reportError(error);
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
