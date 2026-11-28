import { NextResponse, type NextRequest } from "next/server";
import { getEnv } from "@/core/env";
import { NO_INDEX_HEADER, TEST_ACCESS_EXEMPT_PATHS, checkTestAccess } from "@/core/test-access";

/**
 * Ambiente de test (`APP_ENV=test`): toda la app pide usuario y contraseña de acceso y responde con
 * la cabecera que impide indexar. En los demás ambientes no hace nada.
 */
export function proxy(request: NextRequest) {
  const env = getEnv();
  if (env.APP_ENV !== "test") return NextResponse.next();

  const allowed =
    TEST_ACCESS_EXEMPT_PATHS.includes(request.nextUrl.pathname) ||
    checkTestAccess(
      request.headers.get("authorization"),
      env.TEST_ACCESS_USER,
      env.TEST_ACCESS_PASSWORD,
    );

  const response = allowed
    ? NextResponse.next()
    : new NextResponse("No autorizado", {
        status: 401,
        headers: { "WWW-Authenticate": 'Basic realm="Family Jump (test)", charset="UTF-8"' },
      });
  response.headers.set(NO_INDEX_HEADER.name, NO_INDEX_HEADER.value);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
