/**
 * Guardia de `/admin` (se completa en P15 con la sesión del personal).
 * Todo lo que cuelga de `/admin`, salvo el ingreso, exige una de las dos formas de estar adentro.
 * Mientras no exista el ingreso del personal, nadie entra: una cuenta de cliente NUNCA da acceso a
 * `/admin`. Única excepción: la página de muestra de componentes, solo en desarrollo local.
 */
export type AdminAccess = "allow" | "login";

const LOGIN_PATH = "/admin/ingresar";
/** Pantalla del puesto: sin operador activo es lo único que se ve (elegir quién opera con su PIN). */
const OPERATOR_PATH = "/admin/operador";

export const ADMIN_LOGIN_PATH = LOGIN_PATH;

export function isAdminPath(pathname: string): boolean {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

export function adminAccess(
  pathname: string,
  appEnv: "local" | "test" | "production",
  hasStaffCookie = false,
): AdminAccess {
  // Con una cookie de sesión del personal se pasa a la pantalla, que valida la sesión de verdad
  // (y cada acción vuelve a validar con `authorize`). La cookie sola NO es una sesión.
  if (hasStaffCookie) return "allow";
  if (pathname === LOGIN_PATH || pathname.startsWith(`${LOGIN_PATH}/`)) return "allow";
  if (pathname === OPERATOR_PATH) return "allow";
  if (appEnv === "local" && (pathname === "/admin/_ui" || pathname.startsWith("/admin/_ui/")))
    return "allow";
  return "login";
}
