/**
 * Jerarquía de roles (docs/15, sección 5). El superadmin vale nivel 100.
 *
 * - Solo se crean, editan o asignan roles de nivel **menor** al propio, y solo se gestionan personas
 *   de nivel menor.
 * - Nadie da un permiso que no tiene, ni se cambia su propio rol.
 * - Un rol de sistema no se borra ni cambia de nivel o de `key`; sí de nombre.
 * - No se archiva un rol con personas activas, ni se desactiva al último admin activo.
 *
 * Funciones puras: cada una devuelve `null` si está permitido o el mensaje en español si no.
 */
export const SUPERADMIN_LEVEL = 100;
export const ADMIN_ROLE_KEY = "admin";

export type RuleResult = string | null;

export function levelOfActor(actor: { isSuperadmin: boolean; roleLevel: number | null }): number {
  return actor.isSuperadmin ? SUPERADMIN_LEVEL : (actor.roleLevel ?? 0);
}

/** Solo se crean, editan o asignan roles de nivel menor al propio. */
export function canManageRole(actorLevel: number, roleLevel: number): RuleResult {
  return roleLevel < actorLevel ? null : "Solo podés gestionar roles de un nivel menor al tuyo.";
}

/** Solo se gestionan personas de nivel menor al propio. */
export function canManagePerson(actorLevel: number, targetLevel: number): RuleResult {
  return targetLevel < actorLevel
    ? null
    : "Solo podés gestionar personas de un nivel menor al tuyo.";
}

/** Nadie se cambia su propio rol ni se da permisos a sí mismo. */
export function notSelf(
  actorStaffMemberId: string | null,
  targetStaffMemberId: string,
): RuleResult {
  return actorStaffMemberId && actorStaffMemberId === targetStaffMemberId
    ? "No podés cambiar tu propio rol ni tus propios permisos."
    : null;
}

/** Nadie da un permiso que no tiene (y, si lleva tope, no puede dar uno mayor al suyo). */
export function canGrantPermissions(
  actor: { isSuperadmin: boolean; permissions: ReadonlyMap<string, number | null> },
  requested: { permission: string; value?: number | null }[],
): RuleResult {
  if (actor.isSuperadmin) return null;
  for (const item of requested) {
    if (!actor.permissions.has(item.permission)) return "No podés dar un permiso que vos no tenés.";
    const own = actor.permissions.get(item.permission);
    if (
      item.value !== undefined &&
      item.value !== null &&
      own !== null &&
      own !== undefined &&
      item.value > own
    ) {
      return "No podés dar un tope mayor al tuyo.";
    }
  }
  return null;
}

export interface RoleFacts {
  key: string;
  level: number;
  isSystem: boolean;
}

/** Un rol de sistema no se borra ni cambia de nivel o de key; sí de nombre. */
export function canEditRoleFields(
  role: RoleFacts,
  change: { key?: string; level?: number; archive?: boolean },
): RuleResult {
  if (!role.isSystem) return null;
  if (change.archive) return "Un rol de sistema no se puede borrar.";
  if (change.level !== undefined && change.level !== role.level)
    return "Un rol de sistema no puede cambiar de nivel.";
  if (change.key !== undefined && change.key !== role.key)
    return "Un rol de sistema no puede cambiar su identificador.";
  return null;
}

/** No se archiva un rol con personas activas. */
export function canArchiveRole(activePeople: number): RuleResult {
  return activePeople > 0 ? "No se puede archivar un rol que tiene personas activas." : null;
}

/** No se desactiva (ni se le saca el rol admin) al último admin activo. */
export function canRemoveAdmin(activeAdmins: number): RuleResult {
  return activeAdmins <= 1 ? "No se puede dejar al negocio sin ningún admin activo." : null;
}

export function validateLevel(level: number): RuleResult {
  return Number.isInteger(level) && level >= 1 && level <= 99
    ? null
    : "El nivel tiene que estar entre 1 y 99.";
}
