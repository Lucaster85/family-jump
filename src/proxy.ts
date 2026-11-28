import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_LOGIN_PATH, adminAccess, isAdminPath } from "@/core/admin-guard";
import { getEnv } from "@/core/env";
import { STAFF_COOKIE } from "@/modules/staff-auth/cookie-names";
import { newNonce, securityHeaders } from "@/core/security-headers";
import { NO_INDEX_HEADER, TEST_ACCESS_EXEMPT_PATHS, checkTestAccess } from "@/core/test-access";

/**
 * 1) Ambiente de test (`APP_ENV=test`): toda la app pide usuario y contraseña de acceso y responde
 *    con la cabecera que impide indexar.
 * 2) Guardia de `/admin`: sin ingreso del personal no se entra (cada acción además valida con `authorize`).
 * 3) Cabeceras de seguridad en TODA respuesta, con la política de contenido y su `nonce` por pedido.
 */
export function proxy(request: NextRequest) {
  const env = getEnv();
  const pathname = request.nextUrl.pathname;
  const isTest = env.APP_ENV === "test";

  const nonce = newNonce();
  const mediaOrigin = originOf(env.R2_PUBLIC_BASE_URL);
  // NODE_ENV es una variable del propio framework (no de la instalación): React la necesita en desarrollo.
  // eslint-disable-next-line no-restricted-syntax
  const isDevelopment = process.env.NODE_ENV === "development";
  const headers = securityHeaders({ nonce, appEnv: env.APP_ENV, isDevelopment, mediaOrigin });

  const finish = (response: NextResponse) => {
    for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
    if (isTest) response.headers.set(NO_INDEX_HEADER.name, NO_INDEX_HEADER.value);
    return response;
  };

  if (isTest) {
    const allowed =
      TEST_ACCESS_EXEMPT_PATHS.includes(pathname) ||
      checkTestAccess(
        request.headers.get("authorization"),
        env.TEST_ACCESS_USER,
        env.TEST_ACCESS_PASSWORD,
      );
    if (!allowed) {
      return finish(
        new NextResponse("No autorizado", {
          status: 401,
          headers: { "WWW-Authenticate": 'Basic realm="Family Jump (test)", charset="UTF-8"' },
        }),
      );
    }
  }

  if (
    isAdminPath(pathname) &&
    adminAccess(pathname, env.APP_ENV, request.cookies.has(STAFF_COOKIE)) === "login"
  ) {
    return finish(NextResponse.redirect(new URL(ADMIN_LOGIN_PATH, request.url)));
  }

  // Next lee el nonce de la política de contenido del pedido y se lo agrega a sus propios scripts.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", headers["Content-Security-Policy"]);
  return finish(NextResponse.next({ request: { headers: requestHeaders } }));
}

function originOf(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    return new URL(url).origin;
  } catch {
    return undefined;
  }
}

// Corre en todo pedido menos los archivos estáticos, también en los de precarga de enlaces:
// la guardia de /admin y las cabeceras no se saltean.
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
