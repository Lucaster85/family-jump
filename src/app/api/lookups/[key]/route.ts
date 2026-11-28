import { runLookup } from "@/core/lookups";
import "@/core/lookups/definitions";
import { getActionRuntime } from "@/modules/_shared/runtime";

/**
 * `GET /api/lookups/<clave>?q=&limit=`: consulta liviana para llenar un selector.
 * Exige SESIÓN del personal (no permiso) y devuelve solo identificador y nombre.
 */
export async function GET(request: Request, context: { params: Promise<{ key: string }> }) {
  const { key } = await context.params;
  const url = new URL(request.url);
  const runtime = getActionRuntime();
  const session = await runtime.getStaffSession();
  const authContext = runtime.getAuthContext(session);

  const result = await runLookup(key, {
    db: runtime.getDb(),
    session,
    q: url.searchParams.get("q") ?? undefined,
    limit: Number(url.searchParams.get("limit") ?? "") || undefined,
    isModuleEnabled: (module) => authContext.isModuleEnabled(module),
  });

  if (result.status === "unauthorized")
    return Response.json({ error: "No autorizado" }, { status: 401 });
  if (result.status === "not_found") return Response.json({ error: "No existe" }, { status: 404 });
  return Response.json({ items: result.items }, { headers: { "Cache-Control": "no-store" } });
}
