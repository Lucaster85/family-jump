import { getPool } from "@/core/db/client";
import { countPendingMigrations } from "@/core/db/migrations-status";

/**
 * Control de salud: responde bien si la app conecta a la base y no hay migraciones pendientes.
 * No devuelve datos.
 */
export async function GET() {
  try {
    const pending = await countPendingMigrations(getPool());
    if (pending > 0) return Response.json({ status: "error" }, { status: 503 });
    return Response.json({ status: "ok" });
  } catch {
    return Response.json({ status: "error" }, { status: 503 });
  }
}
