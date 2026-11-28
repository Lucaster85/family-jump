"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { audit, auditActorOf } from "@/core/audit";
import type { Database } from "@/core/db/client";
import { roles, staffMembers } from "@/core/db/schema";
import { canManagePerson, loadActorFacts, notSelf } from "@/core/staff";
import { resetPasswordToTemporary, resetTwoFactor, setPin, unlockPin } from "@/core/staff-auth";
import { defineAction } from "@/modules/_shared/action";
import { ActionError } from "@/modules/_shared/errors";
import { getSecurityConfig } from "../server";

const id = z.string().length(26);
const access = { kind: "staff", permission: "staff.manage" } as const;

async function loadTarget(db: Database, staffMemberId: string) {
  const [row] = await db
    .select({ member: staffMembers, level: roles.level })
    .from(staffMembers)
    .innerJoin(roles, eq(roles.id, staffMembers.roleId))
    .where(eq(staffMembers.id, staffMemberId))
    .limit(1);
  if (!row) throw new ActionError("not_found", "No encontramos a esa persona.");
  return row;
}

/** Alguien con permiso y nivel mayor fija o reinicia el PIN de otra persona. Queda auditado. */
export const setStaffPinAction = defineAction({
  name: "staff.setPin",
  access,
  input: z.object({ staffMemberId: id, pin: z.string().min(1).max(12) }),
  transactional: true,
  handler: async ({ staffMemberId, pin }, { db: tx, staff }) => {
    const db = tx as unknown as Database;
    const actor = await loadActorFacts(db, staff!);
    const { member, level } = await loadTarget(db, staffMemberId);
    const blocked = notSelf(actor.staffMemberId, member.id) ?? canManagePerson(actor.level, level);
    if (blocked) throw new ActionError("hierarchy", blocked);
    try {
      await setPin(db, await getSecurityConfig(), member.id, pin);
    } catch (error) {
      throw new ActionError(
        "invalid_pin",
        error instanceof Error ? error.message : "El PIN no es válido.",
      );
    }
    // Nunca se guarda el PIN: solo que se reinició.
    await audit(tx as never, {
      actor: auditActorOf(staff!),
      action: "staff.pin_reset",
      entityType: "staff_member",
      entityId: member.id,
    });
  },
});

/** Desbloquea a una persona bloqueada por PIN fallidos. */
export const unlockStaffAction = defineAction({
  name: "staff.unlock",
  access,
  input: z.object({ staffMemberId: id }),
  transactional: true,
  handler: async ({ staffMemberId }, { db: tx, staff }) => {
    const db = tx as unknown as Database;
    const actor = await loadActorFacts(db, staff!);
    const { member, level } = await loadTarget(db, staffMemberId);
    const blocked = canManagePerson(actor.level, level);
    if (blocked) throw new ActionError("hierarchy", blocked);
    await unlockPin(db, member.id);
    await audit(tx as never, {
      actor: auditActorOf(staff!),
      action: "staff.unlocked",
      entityType: "staff_member",
      entityId: member.id,
    });
  },
});

/** Contraseña olvidada: alguien de nivel mayor genera una temporal nueva (se muestra UNA vez). Queda auditado. */
export const resetStaffPasswordAction = defineAction({
  name: "staff.resetPassword",
  access,
  input: z.object({ staffMemberId: id }),
  transactional: true,
  handler: async ({ staffMemberId }, { db: tx, staff }) => {
    const db = tx as unknown as Database;
    const actor = await loadActorFacts(db, staff!);
    const { member, level } = await loadTarget(db, staffMemberId);
    const blocked = notSelf(actor.staffMemberId, member.id) ?? canManagePerson(actor.level, level);
    if (blocked) throw new ActionError("hierarchy", blocked);
    if (!member.userId)
      throw new ActionError("no_login", "Esta persona no ingresa con usuario y contraseña.");
    const temporaryPassword = await resetPasswordToTemporary(db, member.userId);
    await audit(tx as never, {
      actor: auditActorOf(staff!),
      action: "staff.password_reset",
      entityType: "staff_member",
      entityId: member.id,
    });
    return { temporaryPassword };
  },
});

/** Reinicia el segundo factor de una persona (lo configura de nuevo en su próximo ingreso). El del superadmin solo se reinicia por script. */
export const resetStaffTwoFactorAction = defineAction({
  name: "staff.resetTwoFactor",
  access,
  input: z.object({ staffMemberId: id }),
  transactional: true,
  handler: async ({ staffMemberId }, { db: tx, staff }) => {
    const db = tx as unknown as Database;
    const actor = await loadActorFacts(db, staff!);
    const { member, level } = await loadTarget(db, staffMemberId);
    const blocked = notSelf(actor.staffMemberId, member.id) ?? canManagePerson(actor.level, level);
    if (blocked) throw new ActionError("hierarchy", blocked);
    if (!member.userId)
      throw new ActionError("no_login", "Esta persona no ingresa con usuario y contraseña.");
    await resetTwoFactor(db, member.userId);
    await audit(tx as never, {
      actor: auditActorOf(staff!),
      action: "staff.two_factor_reset",
      entityType: "staff_member",
      entityId: member.id,
    });
  },
});

/** Mi perfil: fijo o cambio mi propio PIN (con ingreso personal). */
export const setMyPinAction = defineAction({
  name: "staff.setMyPin",
  access: { kind: "session" },
  input: z.object({ pin: z.string().min(1).max(12) }),
  transactional: true,
  handler: async ({ pin }, { db: tx, session }) => {
    const db = tx as unknown as Database;
    if (!session?.staffMemberId)
      throw new ActionError("no_staff", "El superadmin no opera con PIN.");
    try {
      await setPin(db, await getSecurityConfig(), session.staffMemberId, pin);
    } catch (error) {
      throw new ActionError(
        "invalid_pin",
        error instanceof Error ? error.message : "El PIN no es válido.",
      );
    }
  },
});
