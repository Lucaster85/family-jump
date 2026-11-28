import { notFound } from "next/navigation";
import { authorize, AuthorizationError, type AuthorizedActor } from "@/core/auth/authorize";
import type { PermissionKey } from "@/core/auth/permissions";
import { getActionRuntime } from "./runtime";

/**
 * Para las pantallas del sistema interno (servidor): exige sesión y permiso con el mismo `authorize`
 * que las acciones. Sin permiso, la pantalla no existe (404). Ocultar el menú no es seguridad.
 */
export async function requirePermission(permission: PermissionKey): Promise<AuthorizedActor> {
  const runtime = getActionRuntime();
  try {
    return await authorize(runtime.getAuthContext(await runtime.getStaffSession()), permission);
  } catch (error) {
    if (error instanceof AuthorizationError) notFound();
    throw error;
  }
}
