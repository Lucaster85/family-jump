import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { PERMISSIONS, type PermissionKey } from "@/core/auth/permissions";
import type { Database } from "@/core/db/client";
import {
  locations,
  rolePermissions,
  roles,
  staffMemberLocations,
  staffMembers,
  staffPermissionGrants,
} from "@/core/db/schema";

export async function listRoles(db: Database) {
  return db
    .select()
    .from(roles)
    .where(isNull(roles.archivedAt))
    .orderBy(desc(roles.level), asc(roles.name));
}

export async function listStaff(db: Database) {
  return db
    .select({
      id: staffMembers.id,
      firstName: staffMembers.firstName,
      lastName: staffMembers.lastName,
      email: staffMembers.email,
      isActive: staffMembers.isActive,
      roleId: roles.id,
      roleName: roles.name,
      roleLevel: roles.level,
    })
    .from(staffMembers)
    .innerJoin(roles, eq(roles.id, staffMembers.roleId))
    .where(isNull(staffMembers.archivedAt))
    .orderBy(asc(staffMembers.lastName), asc(staffMembers.firstName));
}

/** Ficha de una persona: datos, sedes y permisos extra (aparte, con su motivo y quién los dio). */
export async function getStaffDetail(db: Database, id: string) {
  const [row] = await db
    .select({
      member: staffMembers,
      roleName: roles.name,
      roleKey: roles.key,
      roleLevel: roles.level,
    })
    .from(staffMembers)
    .innerJoin(roles, eq(roles.id, staffMembers.roleId))
    .where(eq(staffMembers.id, id))
    .limit(1);
  if (!row) return null;
  const [memberLocations, extras] = await Promise.all([
    db
      .select({ id: locations.id, name: locations.name })
      .from(staffMemberLocations)
      .innerJoin(locations, eq(locations.id, staffMemberLocations.locationId))
      .where(eq(staffMemberLocations.staffMemberId, id)),
    db
      .select()
      .from(staffPermissionGrants)
      .where(eq(staffPermissionGrants.staffMemberId, id))
      .orderBy(asc(staffPermissionGrants.permission)),
  ]);
  return { ...row, locations: memberLocations, extras };
}

/** Un rol con sus permisos. */
export async function getRoleDetail(db: Database, id: string) {
  const [role] = await db.select().from(roles).where(eq(roles.id, id)).limit(1);
  if (!role) return null;
  const permissions = await db
    .select({ permission: rolePermissions.permission, value: rolePermissions.value })
    .from(rolePermissions)
    .where(eq(rolePermissions.roleId, id));
  return { role, permissions };
}

export interface WhoCanDo {
  byRole: { id: string; name: string; roleName: string }[];
  byExtra: { id: string; name: string; reason: string }[];
}

/** "Quién puede hacer esto": separa quién lo tiene por su rol y quién por un permiso extra. Solo personas activas. */
export async function whoCanDo(db: Database, permission: PermissionKey): Promise<WhoCanDo> {
  if (!(permission in PERMISSIONS)) return { byRole: [], byExtra: [] };
  const roleRows = await db
    .select({ roleId: rolePermissions.roleId })
    .from(rolePermissions)
    .where(eq(rolePermissions.permission, permission));
  const roleIds = roleRows.map((r) => r.roleId);
  const byRole = roleIds.length
    ? await db
        .select({
          id: staffMembers.id,
          first: staffMembers.firstName,
          last: staffMembers.lastName,
          roleName: roles.name,
        })
        .from(staffMembers)
        .innerJoin(roles, eq(roles.id, staffMembers.roleId))
        .where(
          and(
            inArray(staffMembers.roleId, roleIds),
            eq(staffMembers.isActive, true),
            isNull(staffMembers.archivedAt),
          ),
        )
        .orderBy(asc(staffMembers.lastName))
    : [];
  const byExtra = await db
    .select({
      id: staffMembers.id,
      first: staffMembers.firstName,
      last: staffMembers.lastName,
      reason: staffPermissionGrants.reason,
    })
    .from(staffPermissionGrants)
    .innerJoin(staffMembers, eq(staffMembers.id, staffPermissionGrants.staffMemberId))
    .where(
      and(
        eq(staffPermissionGrants.permission, permission),
        eq(staffMembers.isActive, true),
        isNull(staffMembers.archivedAt),
      ),
    )
    .orderBy(asc(staffMembers.lastName));
  return {
    byRole: byRole.map((r) => ({ id: r.id, name: `${r.first} ${r.last}`, roleName: r.roleName })),
    byExtra: byExtra.map((r) => ({ id: r.id, name: `${r.first} ${r.last}`, reason: r.reason })),
  };
}
