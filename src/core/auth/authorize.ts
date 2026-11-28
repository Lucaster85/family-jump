import type { ModuleKey } from "../modules/modules";
import { PERMISSIONS, type PermissionKey } from "./permissions";

/** Sesión del personal ya resuelta (la implementan P14 y P15; en P10 se prueba con dobles). */
export interface StaffSession {
  /** `null` si es el superadmin (no tiene ficha de personal). */
  staffMemberId: string | null;
  /** El usuario de ingreso; `null` si la sesión es con PIN. */
  userId: string | null;
  isSuperadmin: boolean;
  method: "password" | "pin";
  /** Sedes donde trabaja la persona. El superadmin vale para todas. */
  locationIds: readonly string[];
  /** El puesto del local donde opera (solo con PIN). */
  deviceId?: string | null;
}

/** Permisos efectivos de una persona: clave del permiso y su tope (`null` si no lleva valor). */
export type EffectivePermissions = ReadonlyMap<string, number | null>;

export interface AuthContext {
  session: StaffSession | null;
  /** Permisos del rol más los extra; en los que llevan valor vale el mayor. Sin caché. */
  getPermissions(staffMemberId: string): Promise<EffectivePermissions>;
  isModuleEnabled(module: ModuleKey): Promise<boolean>;
}

export type AuthorizationFailure =
  "no_session" | "module_off" | "forbidden" | "pin_not_allowed" | "wrong_location";

export class AuthorizationError extends Error {
  constructor(readonly code: AuthorizationFailure) {
    super("No autorizado");
    this.name = "AuthorizationError";
  }
}

export interface AuthorizedActor {
  /** Quién queda como autor: la persona del personal o, para el superadmin, su usuario. */
  actorId: string;
  staffMemberId: string | null;
  userId: string | null;
  method: "password" | "pin";
  /** Tope del permiso, si lleva valor. */
  limit: number | null;
}

/**
 * Helper único de autorización. Rechaza (con `AuthorizationError`) si:
 *  1. No hay sesión del personal vigente.
 *  2. El módulo del permiso está apagado.
 *  3. La persona no tiene el permiso (rol más extras). El superadmin tiene todos.
 *  4. La sesión es con PIN y el permiso no lo admite.
 *  5. Se indicó una sede y la persona no trabaja en ella.
 * Ocultar un menú o apagar un módulo no es seguridad: cada acción del servidor llama a esto.
 */
export async function authorize(
  ctx: AuthContext,
  permission: PermissionKey,
  options: { locationId?: string } = {},
): Promise<AuthorizedActor> {
  const { session } = ctx;
  if (!session) throw new AuthorizationError("no_session");

  const definition = PERMISSIONS[permission];
  if (definition.module && !(await ctx.isModuleEnabled(definition.module))) {
    throw new AuthorizationError("module_off");
  }

  let limit: number | null = null;
  if (!session.isSuperadmin) {
    if (!session.staffMemberId) throw new AuthorizationError("forbidden");
    const effective = await ctx.getPermissions(session.staffMemberId);
    if (!effective.has(permission)) throw new AuthorizationError("forbidden");
    limit = effective.get(permission) ?? null;
  }

  if (session.method === "pin" && !definition.allowsPin) {
    throw new AuthorizationError("pin_not_allowed");
  }

  if (
    options.locationId &&
    !session.isSuperadmin &&
    !session.locationIds.includes(options.locationId)
  ) {
    throw new AuthorizationError("wrong_location");
  }

  const actorId = session.staffMemberId ?? session.userId;
  if (!actorId) throw new AuthorizationError("no_session");
  return {
    actorId,
    staffMemberId: session.staffMemberId,
    userId: session.userId,
    method: session.method,
    limit,
  };
}
