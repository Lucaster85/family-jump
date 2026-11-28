"use server";

import { and, count, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { audit, auditActorOf } from "@/core/audit";
import { PERMISSIONS, type PermissionKey } from "@/core/auth/permissions";
import {
  locations,
  rolePermissions,
  roles,
  staffMemberLocations,
  staffMembers,
  staffPermissionGrants,
} from "@/core/db/schema";
import { newId } from "@/core/ids";
import { PasswordError, createStaffLogin } from "@/core/staff-auth";
import {
  ADMIN_ROLE_KEY,
  canArchiveRole,
  canEditRoleFields,
  canGrantPermissions,
  canManagePerson,
  canManageRole,
  canRemoveAdmin,
  loadActorFacts,
  notSelf,
  validateLevel,
  type RuleResult,
} from "@/core/staff";
import type { Database } from "@/core/db/client";
import { defineAction } from "@/modules/_shared/action";
import { ActionError } from "@/modules/_shared/errors";
import {
  createRoleInput,
  createStaffInput,
  grantInput,
  id,
  updateRoleInput,
  updateStaffInput,
} from "../schemas";

const access = { kind: "staff", permission: "staff.manage" } as const;

/** Una regla de jerarquía incumplida corta la acción con su mensaje en español. */
function enforce(result: RuleResult): void {
  if (result) throw new ActionError("hierarchy", result);
}

const toDb = (value: number | null | undefined) =>
  value === null || value === undefined ? null : value.toFixed(2);

async function loadRole(db: Database, roleId: string) {
  const [role] = await db.select().from(roles).where(eq(roles.id, roleId)).limit(1);
  if (!role || role.archivedAt) throw new ActionError("not_found", "No encontramos ese rol.");
  return role;
}

async function loadMember(db: Database, memberId: string) {
  const [row] = await db
    .select({ member: staffMembers, roleLevel: roles.level, roleKey: roles.key })
    .from(staffMembers)
    .innerJoin(roles, eq(roles.id, staffMembers.roleId))
    .where(eq(staffMembers.id, memberId))
    .limit(1);
  if (!row) throw new ActionError("not_found", "No encontramos a esa persona.");
  return row;
}

async function activeAdminCount(db: Database): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(staffMembers)
    .innerJoin(roles, eq(roles.id, staffMembers.roleId))
    .where(
      and(
        eq(roles.key, ADMIN_ROLE_KEY),
        eq(staffMembers.isActive, true),
        isNull(staffMembers.archivedAt),
      ),
    );
  return Number(row?.total ?? 0);
}

async function assertLocationsExist(db: Database, locationIds: string[]) {
  if (locationIds.length === 0) return;
  const found = await db
    .select({ id: locations.id })
    .from(locations)
    .where(inArray(locations.id, locationIds));
  if (found.length !== new Set(locationIds).size)
    throw new ActionError("not_found", "Alguna de las sedes no existe.");
}

async function assertEmailFree(db: Database, email: string | null, exceptId?: string) {
  if (!email) return;
  const [taken] = await db
    .select({ id: staffMembers.id })
    .from(staffMembers)
    .where(eq(staffMembers.email, email))
    .limit(1);
  if (taken && taken.id !== exceptId)
    throw new ActionError("duplicate_email", "Ya hay una persona con ese email.");
}

const fullName = (m: { firstName: string; lastName: string }) => `${m.firstName} ${m.lastName}`;

/** Agrega una persona al equipo con su rol y sus sedes (solo roles de nivel menor al propio). */
export const createStaffMemberAction = defineAction({
  name: "staff.create",
  access,
  input: createStaffInput,
  transactional: true,
  handler: async (input, { db: tx, staff }) => {
    const db = tx as unknown as Database;
    const actor = await loadActorFacts(db, staff!);
    const role = await loadRole(db, input.roleId);
    enforce(canManageRole(actor.level, role.level));
    await assertLocationsExist(db, input.locationIds);
    await assertEmailFree(db, input.email);

    // Si va a ingresar con usuario: se crea su usuario con una contraseña temporal (D14). No se manda ningún email.
    const login = input.email
      ? await createStaffLogin(tx, {
          email: input.email,
          name: `${input.firstName} ${input.lastName}`,
        }).catch((error) => {
          if (error instanceof PasswordError)
            throw new ActionError("duplicate_email", error.message);
          throw error;
        })
      : null;

    const memberId = newId();
    await tx.insert(staffMembers).values({
      id: memberId,
      userId: login?.userId ?? null,
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      phone: input.phone,
      roleId: role.id,
      mustChangePassword: Boolean(login),
    });
    for (const locationId of new Set(input.locationIds)) {
      await tx.insert(staffMemberLocations).values({ staffMemberId: memberId, locationId });
    }
    await audit(tx as never, {
      actor: auditActorOf(staff!),
      action: "staff.created",
      entityType: "staff_member",
      entityId: memberId,
      after: {
        name: `${input.firstName} ${input.lastName}`,
        email: input.email,
        role: role.key,
        locationIds: input.locationIds,
        withLogin: Boolean(login),
      },
    });
    // La contraseña temporal se devuelve UNA sola vez, para dársela en mano. No se guarda en ningún registro.
    return { id: memberId, temporaryPassword: login?.temporaryPassword ?? null };
  },
});

/** Edita a una persona: datos, rol y sedes. Nadie se cambia su propio rol. */
export const updateStaffMemberAction = defineAction({
  name: "staff.update",
  access,
  input: updateStaffInput,
  transactional: true,
  handler: async (input, { db: tx, staff }) => {
    const db = tx as unknown as Database;
    const actor = await loadActorFacts(db, staff!);
    const { member, roleLevel, roleKey } = await loadMember(db, input.id);
    enforce(canManagePerson(actor.level, roleLevel));
    await assertEmailFree(db, input.email, member.id);
    await assertLocationsExist(db, input.locationIds);

    const roleChanged = input.roleId !== member.roleId;
    let newRoleKey = roleKey;
    if (roleChanged) {
      enforce(notSelf(actor.staffMemberId, member.id));
      const role = await loadRole(db, input.roleId);
      enforce(canManageRole(actor.level, role.level));
      newRoleKey = role.key;
      if (roleKey === ADMIN_ROLE_KEY && member.isActive)
        enforce(canRemoveAdmin(await activeAdminCount(db)));
    }

    const before = await db
      .select({ locationId: staffMemberLocations.locationId })
      .from(staffMemberLocations)
      .where(eq(staffMemberLocations.staffMemberId, member.id));
    await tx
      .update(staffMembers)
      .set({
        firstName: input.firstName,
        lastName: input.lastName,
        email: input.email,
        phone: input.phone,
        roleId: input.roleId,
      })
      .where(eq(staffMembers.id, member.id));
    await tx.delete(staffMemberLocations).where(eq(staffMemberLocations.staffMemberId, member.id));
    for (const locationId of new Set(input.locationIds)) {
      await tx.insert(staffMemberLocations).values({ staffMemberId: member.id, locationId });
    }
    await audit(tx as never, {
      actor: auditActorOf(staff!),
      action: roleChanged ? "staff.role_changed" : "staff.updated",
      entityType: "staff_member",
      entityId: member.id,
      before: {
        name: fullName(member),
        email: member.email,
        role: roleKey,
        locationIds: before.map((b) => b.locationId),
      },
      after: {
        name: `${input.firstName} ${input.lastName}`,
        email: input.email,
        role: newRoleKey,
        locationIds: input.locationIds,
      },
    });
  },
});

/** Activa o desactiva a una persona. No se desactiva al último admin activo ni a uno mismo. */
export const setStaffActiveAction = defineAction({
  name: "staff.setActive",
  access,
  input: z.object({ id, active: z.boolean() }),
  transactional: true,
  handler: async ({ id: memberId, active }, { db: tx, staff }) => {
    const db = tx as unknown as Database;
    const actor = await loadActorFacts(db, staff!);
    const { member, roleLevel, roleKey } = await loadMember(db, memberId);
    enforce(canManagePerson(actor.level, roleLevel));
    enforce(notSelf(actor.staffMemberId, member.id));
    if (!active && member.isActive && roleKey === ADMIN_ROLE_KEY)
      enforce(canRemoveAdmin(await activeAdminCount(db)));
    await tx.update(staffMembers).set({ isActive: active }).where(eq(staffMembers.id, member.id));
    await audit(tx as never, {
      actor: auditActorOf(staff!),
      action: active ? "staff.activated" : "staff.deactivated",
      entityType: "staff_member",
      entityId: member.id,
      before: { isActive: member.isActive },
      after: { isActive: active },
    });
  },
});

/** Da un permiso extra a una persona (con motivo). Solo suma, no vence, y nadie da lo que no tiene. */
export const grantExtraPermissionAction = defineAction({
  name: "staff.grantPermission",
  access,
  input: grantInput,
  transactional: true,
  handler: async (input, { db: tx, staff }) => {
    const db = tx as unknown as Database;
    const actor = await loadActorFacts(db, staff!);
    const { member, roleLevel } = await loadMember(db, input.staffMemberId);
    enforce(notSelf(actor.staffMemberId, member.id));
    enforce(canManagePerson(actor.level, roleLevel));
    enforce(canGrantPermissions(actor, [{ permission: input.permission, value: input.value }]));

    const value = toDb(input.value);
    const [existing] = await db
      .select()
      .from(staffPermissionGrants)
      .where(
        and(
          eq(staffPermissionGrants.staffMemberId, member.id),
          eq(staffPermissionGrants.permission, input.permission),
        ),
      )
      .limit(1);
    if (existing) {
      await tx
        .update(staffPermissionGrants)
        .set({ value, reason: input.reason })
        .where(eq(staffPermissionGrants.id, existing.id));
    } else {
      await tx.insert(staffPermissionGrants).values({
        id: newId(),
        staffMemberId: member.id,
        permission: input.permission,
        value,
        reason: input.reason,
      });
    }
    await audit(tx as never, {
      actor: auditActorOf(staff!),
      action: "staff.permission_granted",
      entityType: "staff_member",
      entityId: member.id,
      reason: input.reason,
      before: existing ? { permission: input.permission, value: existing.value } : null,
      after: { permission: input.permission, value },
    });
  },
});

/** Quita un permiso extra. Deja de autorizar desde el pedido siguiente. */
export const revokeExtraPermissionAction = defineAction({
  name: "staff.revokePermission",
  access,
  input: z.object({ staffMemberId: id, permission: z.string().min(1).max(80) }),
  transactional: true,
  handler: async ({ staffMemberId, permission }, { db: tx, staff }) => {
    const db = tx as unknown as Database;
    const actor = await loadActorFacts(db, staff!);
    const { member, roleLevel } = await loadMember(db, staffMemberId);
    enforce(notSelf(actor.staffMemberId, member.id));
    enforce(canManagePerson(actor.level, roleLevel));
    const [existing] = await db
      .select()
      .from(staffPermissionGrants)
      .where(
        and(
          eq(staffPermissionGrants.staffMemberId, member.id),
          eq(staffPermissionGrants.permission, permission),
        ),
      )
      .limit(1);
    if (!existing) return;
    await tx.delete(staffPermissionGrants).where(eq(staffPermissionGrants.id, existing.id));
    await audit(tx as never, {
      actor: auditActorOf(staff!),
      action: "staff.permission_revoked",
      entityType: "staff_member",
      entityId: member.id,
      reason: existing.reason,
      before: { permission, value: existing.value },
    });
  },
});

async function replaceRolePermissions(
  tx: Parameters<typeof audit>[0],
  roleId: string,
  assignments: { permission: string; value?: number | null }[],
) {
  await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId));
  for (const item of assignments) {
    const definition = PERMISSIONS[item.permission as PermissionKey];
    await tx.insert(rolePermissions).values({
      id: newId(),
      roleId,
      permission: item.permission,
      value: definition.hasValue ? toDb(item.value) : null,
    });
  }
}

/** Crea un rol propio (de nivel menor al tuyo) con los permisos que vos tengas. */
export const createRoleAction = defineAction({
  name: "roles.create",
  access,
  input: createRoleInput,
  transactional: true,
  handler: async (input, { db: tx, staff }) => {
    const db = tx as unknown as Database;
    const actor = await loadActorFacts(db, staff!);
    enforce(validateLevel(input.level));
    enforce(canManageRole(actor.level, input.level));
    enforce(canGrantPermissions(actor, input.permissions));
    const [sameKey] = await db
      .select({ id: roles.id })
      .from(roles)
      .where(eq(roles.key, input.key))
      .limit(1);
    if (sameKey) throw new ActionError("duplicate_key", "Ya existe un rol con ese identificador.");

    const roleId = newId();
    await tx.insert(roles).values({
      id: roleId,
      key: input.key,
      name: input.name,
      description: input.description,
      level: input.level,
      isSystem: false,
    });
    await replaceRolePermissions(tx as never, roleId, input.permissions);
    await audit(tx as never, {
      actor: auditActorOf(staff!),
      action: "role.created",
      entityType: "role",
      entityId: roleId,
      after: {
        key: input.key,
        name: input.name,
        level: input.level,
        permissions: input.permissions,
      },
    });
    return { id: roleId };
  },
});

/** Edita un rol: nombre, descripción, nivel y permisos. Los de sistema no cambian de nivel. */
export const updateRoleAction = defineAction({
  name: "roles.update",
  access,
  input: updateRoleInput,
  transactional: true,
  handler: async (input, { db: tx, staff }) => {
    const db = tx as unknown as Database;
    const actor = await loadActorFacts(db, staff!);
    const role = await loadRole(db, input.id);
    enforce(canManageRole(actor.level, role.level));
    enforce(canEditRoleFields(role, { level: input.level }));
    enforce(validateLevel(input.level));
    enforce(canManageRole(actor.level, input.level));

    const current = await db
      .select({ permission: rolePermissions.permission, value: rolePermissions.value })
      .from(rolePermissions)
      .where(eq(rolePermissions.roleId, role.id));
    // Solo se pueden AGREGAR permisos que uno mismo tiene; sacar es libre.
    const added = input.permissions.filter(
      (item) => !current.some((c) => c.permission === item.permission),
    );
    enforce(canGrantPermissions(actor, added));

    await tx
      .update(roles)
      .set({ name: input.name, description: input.description, level: input.level })
      .where(eq(roles.id, role.id));
    await replaceRolePermissions(tx as never, role.id, input.permissions);
    await audit(tx as never, {
      actor: auditActorOf(staff!),
      action: "role.permissions_changed",
      entityType: "role",
      entityId: role.id,
      before: { name: role.name, level: role.level, permissions: current },
      after: { name: input.name, level: input.level, permissions: input.permissions },
    });
  },
});

/** Archiva un rol. No se archivan los de sistema ni los que tienen personas activas. */
export const archiveRoleAction = defineAction({
  name: "roles.archive",
  access,
  input: z.object({ id }),
  transactional: true,
  handler: async ({ id: roleId }, { db: tx, staff }) => {
    const db = tx as unknown as Database;
    const actor = await loadActorFacts(db, staff!);
    const role = await loadRole(db, roleId);
    enforce(canManageRole(actor.level, role.level));
    enforce(canEditRoleFields(role, { archive: true }));
    const [people] = await db
      .select({ total: count() })
      .from(staffMembers)
      .where(
        and(
          eq(staffMembers.roleId, role.id),
          eq(staffMembers.isActive, true),
          isNull(staffMembers.archivedAt),
        ),
      );
    enforce(canArchiveRole(Number(people?.total ?? 0)));
    await tx.update(roles).set({ archivedAt: new Date() }).where(eq(roles.id, role.id));
    await audit(tx as never, {
      actor: auditActorOf(staff!),
      action: "role.archived",
      entityType: "role",
      entityId: role.id,
      before: { key: role.key, name: role.name },
    });
  },
});
