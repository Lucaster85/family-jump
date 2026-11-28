import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_LOGIN_PATH, adminAccess, isAdminPath } from "@/core/admin-guard";
import { getEnv } from "@/core/env";
import { NO_INDEX_HEADER, TEST_ACCESS_EXEMPT_PATHS, checkTestAccess } from "@/core/test-access";

/**
 * 1) Ambiente de test (`APP_ENV=test`): toda la app pide usuario y contraseña de acceso y responde
 *    con la cabecera que impide indexar.
 * 2) Guardia de `/admin`: sin ingreso del personal no se entra (cada acción además valida con `authorize`).
 */
export function proxy(request: NextRequest) {
  const env = getEnv();
  const pathname = request.nextUrl.pathname;
  const isTest = env.APP_ENV === "test";

  if (isTest) {
    const allowed =
      TEST_ACCESS_EXEMPT_PATHS.includes(pathname) ||
      checkTestAccess(
        request.headers.get("authorization"),
        env.TEST_ACCESS_USER,
        env.TEST_ACCESS_PASSWORD,
      );
    if (!allowed) {
      const denied = new NextResponse("No autorizado", {
        status: 401,
        headers: { "WWW-Authenticate": 'Basic realm="Family Jump (test)", charset="UTF-8"' },
      });
      denied.headers.set(NO_INDEX_HEADER.name, NO_INDEX_HEADER.value);
      return denied;
    }
  }

  let response = NextResponse.next();
  if (isAdminPath(pathname) && adminAccess(pathname, env.APP_ENV) === "login") {
    response = NextResponse.redirect(new URL(ADMIN_LOGIN_PATH, request.url));
  }
  if (isTest) response.headers.set(NO_INDEX_HEADER.name, NO_INDEX_HEADER.value);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
