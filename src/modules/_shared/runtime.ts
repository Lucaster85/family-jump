import { headers } from "next/headers";
import { getCustomerSession } from "@/modules/customer-auth/queries/session";
import { getStaffSessionFromCookies } from "@/modules/staff-auth/server";
import type { AuthContext, EffectivePermissions, StaffSession } from "@/core/auth/authorize";
import { getDb, type Database } from "@/core/db/client";
import { getEnv } from "@/core/env";
import { clientIpFrom } from "@/core/client-ip";
import { isModuleEnabled } from "@/core/modules";
import { getEffectivePermissions } from "@/core/staff";

/**
 * Todo lo que `defineAction` necesita del mundo exterior. Se puede reemplazar entero en las pruebas
 * (`setActionRuntime`). Las sesiones del personal y los permisos los implementan P14 y P15.
 */
export interface ActionRuntime {
  getDb(): Database;
  getStaffSession(): Promise<StaffSession | null>;
  getCustomerSession(): Promise<{ userId: string } | null>;
  getAuthContext(session: StaffSession | null): AuthContext;
  getClientIp(): Promise<string>;
  /** Navegador del pedido (evidencia de una firma). Opcional: sin él, queda vacío. */
  getUserAgent?(): Promise<string>;
  /** Clave de las sesiones del personal (para consumir aprobaciones). Opcional: solo la usan las acciones con PIN en el momento. */
  getStaffSecret?(): string;
}

type StaffSessionResolver = () => Promise<StaffSession | null>;
type PermissionsResolver = (staffMemberId: string) => Promise<EffectivePermissions>;

// Hasta P15 no hay sesión del personal. Los permisos efectivos (rol + extras) se calculan en cada pedido (P14).
let staffSessionResolver: StaffSessionResolver = () => getStaffSessionFromCookies();
let permissionsResolver: PermissionsResolver = (staffMemberId) =>
  getEffectivePermissions(getDb(), staffMemberId);

/** Lo llama P15 para enchufar la resolución real de la sesión del personal. */
export function setStaffSessionResolver(resolver: StaffSessionResolver): void {
  staffSessionResolver = resolver;
}

/** Lo llama P14 para enchufar el cálculo real de los permisos efectivos. */
export function setPermissionsResolver(resolver: PermissionsResolver): void {
  permissionsResolver = resolver;
}

const defaultRuntime: ActionRuntime = {
  getDb,
  getStaffSession: () => staffSessionResolver(),
  getCustomerSession: async () => {
    const session = await getCustomerSession();
    return session ? { userId: session.userId } : null;
  },
  getAuthContext: (session) => ({
    session,
    getPermissions: (staffMemberId) => permissionsResolver(staffMemberId),
    isModuleEnabled,
  }),
  getClientIp: async () => clientIpFrom(await headers()),
  getUserAgent: async () => (await headers()).get("user-agent")?.slice(0, 500) ?? "",
  getStaffSecret: () => getEnv().STAFF_SESSION_SECRET,
};

let runtime: ActionRuntime = defaultRuntime;

export function getActionRuntime(): ActionRuntime {
  return runtime;
}

/** Solo para las pruebas. Sin argumento, vuelve al predeterminado. */
export function setActionRuntime(next?: ActionRuntime): void {
  runtime = next ?? defaultRuntime;
}
