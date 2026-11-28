import { getDb } from "@/core/db/client";
import { getEnv } from "@/core/env";
import { getSetting } from "@/core/settings";
import {
  resolveDevice,
  resolveStaffSession,
  type ResolvedStaffSession,
  type SecurityConfig,
} from "@/core/staff-auth";
import { DEVICE_COOKIE, STAFF_COOKIE, readCookie } from "./cookies";

export async function getSecurityConfig(): Promise<SecurityConfig> {
  return getSetting("business.security");
}

/** La sesión del personal de este pedido (con nombre, rol y puesto), o `null`. Renueva el "sin uso". */
export async function getCurrentStaff(): Promise<ResolvedStaffSession | null> {
  const token = await readCookie(STAFF_COOKIE);
  if (!token) return null;
  return resolveStaffSession(
    getDb(),
    getEnv().STAFF_SESSION_SECRET,
    await getSecurityConfig(),
    token,
  );
}

export async function getStaffSessionFromCookies() {
  return (await getCurrentStaff())?.session ?? null;
}

/** El puesto enrolado de este navegador, o `null` si no hay credencial, no existe o fue revocado. */
export async function getCurrentDevice() {
  return resolveDevice(getDb(), getEnv().STAFF_SESSION_SECRET, await readCookie(DEVICE_COOKIE));
}
