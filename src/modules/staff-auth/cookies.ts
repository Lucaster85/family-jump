import { cookies } from "next/headers";
import { getEnv } from "@/core/env";

export { DEVICE_COOKIE, PREAUTH_COOKIE, STAFF_COOKIE } from "./cookie-names";
import { DEVICE_COOKIE, PREAUTH_COOKIE, STAFF_COOKIE } from "./cookie-names";

export const PREAUTH_TTL_MS = 10 * 60_000;
const ONE_YEAR_SECONDS = 365 * 24 * 3600;

function base(maxAge?: number) {
  return {
    httpOnly: true, // el navegador no puede leerla desde JavaScript
    secure: getEnv().APP_ENV !== "local",
    sameSite: "lax" as const,
    path: "/",
    ...(maxAge ? { maxAge } : {}),
  };
}

export async function readCookie(name: string): Promise<string | undefined> {
  return (await cookies()).get(name)?.value;
}

export async function setStaffCookie(token: string): Promise<void> {
  // Cookie de sesión: se borra al cerrar el navegador; el servidor igual la vence a las 12 horas.
  (await cookies()).set(STAFF_COOKIE, token, base());
}

export async function setDeviceCookie(token: string): Promise<void> {
  (await cookies()).set(DEVICE_COOKIE, token, base(ONE_YEAR_SECONDS));
}

export async function setPreauthCookie(value: string): Promise<void> {
  (await cookies()).set(PREAUTH_COOKIE, value, base(PREAUTH_TTL_MS / 1000));
}

export async function clearCookie(name: string): Promise<void> {
  (await cookies()).set(name, "", { ...base(), maxAge: 0 });
}
