import { createHash, timingSafeEqual } from "node:crypto";

/** Cabecera que impide que los buscadores indexen el ambiente de test. */
export const NO_INDEX_HEADER = { name: "X-Robots-Tag", value: "noindex, nofollow, noarchive" };

/** Direcciones que no piden usuario y contraseña en el ambiente de test (control de salud). */
export const TEST_ACCESS_EXEMPT_PATHS = ["/api/health"];

const digest = (value: string) => createHash("sha256").update(value).digest();

/**
 * Control de acceso del ambiente de test (`APP_ENV=test`): toda la app pide usuario y contraseña
 * (autenticación básica). Si las credenciales no están configuradas, nadie entra.
 */
export function checkTestAccess(
  authorization: string | null | undefined,
  expectedUser: string | undefined,
  expectedPassword: string | undefined,
): boolean {
  if (!expectedUser || !expectedPassword) return false;
  if (!authorization?.startsWith("Basic ")) return false;
  const decoded = Buffer.from(authorization.slice("Basic ".length).trim(), "base64").toString(
    "utf8",
  );
  const separator = decoded.indexOf(":");
  if (separator < 0) return false;
  const user = decoded.slice(0, separator);
  const password = decoded.slice(separator + 1);
  const userOk = timingSafeEqual(digest(user), digest(expectedUser));
  const passwordOk = timingSafeEqual(digest(password), digest(expectedPassword));
  return userOk && passwordOk;
}
