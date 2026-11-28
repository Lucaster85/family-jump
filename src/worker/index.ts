import mysql from "mysql2/promise";
import { waitForSchema } from "../core/db/migrations-status";
import { getEnv } from "../core/env";

// Entrada del servicio `worker`. En P3 espera a que el esquema esté al día y queda vivo;
// el ciclo de tareas llega en P6.
async function main() {
  const connection = await mysql.createConnection({ uri: getEnv().DATABASE_URL, timezone: "Z" });
  let stopping = false;
  const stop = () => {
    stopping = true;
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);

  await waitForSchema(connection);
  console.log("Worker listo: el esquema está al día.");

  while (!stopping) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  await connection.end();
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
