import { and, eq, inArray, isNull } from "drizzle-orm";
import type { Database } from "../db/client";
import {
  permissionDefaultsApplied,
  rolePermissions,
  roles,
  staffMembers,
  staffPermissionGrants,
} from "../db/schema";
import { withTransaction } from "../db/transaction";
import { nowUtc } from "../dates";
import { newId } from "../ids";
import { PERMISSIONS, isPermissionKey, type PermissionDefinition } from "../auth/permissions";

type Value = string | null;
const num = (value: Value): number | null => (value === null ? null : Number(value));

/**
 * Permisos efectivos de una persona: los de su rol más los permisos extra. En los que llevan valor
 * (un tope), vale el MAYOR. Se calcula en cada pedido, **sin caché**. Una persona inactiva o archivada
 * no tiene ninguno. Los permisos que ya no existen en el catálogo se ignoran.
 */
export async function getEffectivePermissions(
  db: Database,
  staffMemberId: string,
): Promise<Map<string, number | null>> {
  const [member] = await db
    .select({
      roleId: staffMembers.roleId,
      isActive: staffMembers.isActive,
      archivedAt: staffMembers.archivedAt,
    })
    .from(staffMembers)
    .where(eq(staffMembers.id, staffMemberId))
    .limit(1);
  const effective = new Map<string, number | null>();
  if (!member || !member.isActive || member.archivedAt) return effective;

  const [fromRole, extras] = await Promise.all([
    db
      .select({ permission: rolePermissions.permission, value: rolePermissions.value })
      .from(rolePermissions)
      .where(eq(rolePermissions.roleId, member.roleId)),
    db
      .select({ permission: staffPermissionGrants.permission, value: staffPermissionGrants.value })
      .from(staffPermissionGrants)
      .where(eq(staffPermissionGrants.staffMemberId, staffMemberId)),
  ]);

  for (const row of [...fromRole, ...extras]) {
    if (!isPermissionKey(row.permission)) continue;
    const value = num(row.value);
    if (!effective.has(row.permission)) {
      effective.set(row.permission, value);
      continue;
    }
    const current = effective.get(row.permission) as number | null;
    // Con valor, el mayor; si alguno no tiene tope (null), queda sin tope.
    effective.set(
      row.permission,
      current === null || value === null ? null : Math.max(current, value),
    );
  }
  return effective;
}

/**
 * Asigna los permisos por defecto de cada permiso del catálogo que todavía no se asignó, a los roles
 * de sistema que lo reciben (se buscan por `key`), y lo anota. **Una sola vez por permiso**: si el
 * cliente después se lo saca a un rol, no vuelve. Se llama después de migrar.
 */
export async function applyPermissionDefaults(db: Database): Promise<string[]> {
  const done = new Set(
    (await db.select().from(permissionDefaultsApplied)).map((row) => row.permission),
  );
  const applied: string[] = [];
  for (const [permission, definition] of Object.entries(PERMISSIONS)) {
    if (done.has(permission)) continue;
    await withTransaction(
      async (tx) => {
        const targets = definition.defaultRoles.length
          ? await tx
              .select({ id: roles.id, key: roles.key })
              .from(roles)
              .where(
                and(inArray(roles.key, [...definition.defaultRoles]), isNull(roles.archivedAt)),
              )
          : [];
        for (const role of targets) {
          // Un permiso con valor (etapa 4: el tope de descuento) se asigna con el valor de ese rol.
          const value = (definition as PermissionDefinition).defaultValues?.[role.key];
          await tx
            .insert(rolePermissions)
            .ignore()
            .values({
              id: newId(),
              roleId: role.id,
              permission,
              value: value === undefined ? null : value.toFixed(2),
            });
        }
        await tx
          .insert(permissionDefaultsApplied)
          .ignore()
          .values({ permission, appliedAt: nowUtc() });
      },
      { db },
    );
    applied.push(permission);
  }
  return applied;
}
