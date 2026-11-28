import { getDb, getPool } from "@/core/db/client";
import { getEnv } from "@/core/env";
import { checkHealth } from "@/core/health";

/**
 * Control de salud: responde bien si la base contesta, no hay migraciones pendientes y el worker dio
 * señales en los últimos 5 minutos. No devuelve datos (solo el estado).
 */
export async function GET() {
  try {
    const report = await checkHealth({
      db: getDb(),
      runner: getPool(),
      requireWorker: getEnv().APP_ENV !== "local",
    });
    return Response.json({ status: report.ok ? "ok" : "error" }, { status: report.ok ? 200 : 503 });
  } catch {
    return Response.json({ status: "error" }, { status: 503 });
  }
}
