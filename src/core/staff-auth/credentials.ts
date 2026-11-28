import { and, eq } from "drizzle-orm";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import type { Database, DbExecutor } from "../db/client";
import { accounts, roles, staffMembers, twoFactors, users } from "../db/schema";
import { withTransaction } from "../db/transaction";
import { nowUtc } from "../dates";
import { newId } from "../ids";
import { ADMIN_ROLE_KEY } from "../staff/hierarchy";
import { decryptSecret, encryptSecret, generateTemporaryPassword, sha256 } from "./crypto";
import { endSessionsOfUser, type SecurityConfig } from "./sessions";
import { generateBackupCodes, generateTotpSecret, verifyTotp } from "./totp";

// Hash falso para gastar el mismo tiempo cuando la cuenta no existe (no revelar si el email existe).
let dummyHash: Promise<string> | undefined;

export interface StaffIdentity {
  userId: string;
  staffMemberId: string | null;
  isSuperadmin: boolean;
  email: string;
  name: string;
  roleKey: string | null;
  mustChangePassword: boolean;
}

/**
 * Verifica email y contraseña de una persona del personal o del superadmin. Una cuenta de CLIENTE
 * nunca da acceso interno: sin ficha de personal activa (ni ser superadmin), es "inválido". El
 * mensaje al usuario es siempre el mismo.
 */
export async function verifyStaffCredentials(
  db: Database,
  email: string,
  password: string,
): Promise<StaffIdentity | null> {
  const normalized = email.trim().toLowerCase();
  const [user] = await db.select().from(users).where(eq(users.email, normalized)).limit(1);
  const [account] = user
    ? await db
        .select()
        .from(accounts)
        .where(and(eq(accounts.userId, user.id), eq(accounts.providerId, "credential")))
        .limit(1)
    : [];

  dummyHash ??= hashPassword("contraseña-falsa-para-igualar-tiempos");
  const valid = await verifyPassword({ hash: account?.password ?? (await dummyHash), password });
  if (!user || !account?.password || !valid || user.status !== "active") return null;

  if (user.isSuperadmin) {
    return {
      userId: user.id,
      staffMemberId: null,
      isSuperadmin: true,
      email: user.email,
      name: user.name,
      roleKey: null,
      mustChangePassword: user.mustChangePassword,
    };
  }
  const [member] = await db
    .select({ member: staffMembers, roleKey: roles.key })
    .from(staffMembers)
    .innerJoin(roles, eq(roles.id, staffMembers.roleId))
    .where(eq(staffMembers.userId, user.id))
    .limit(1);
  if (!member || !member.member.isActive || member.member.archivedAt) return null;
  return {
    userId: user.id,
    staffMemberId: member.member.id,
    isSuperadmin: false,
    email: user.email,
    name: `${member.member.firstName} ${member.member.lastName}`,
    roleKey: member.roleKey,
    mustChangePassword: member.member.mustChangePassword,
  };
}

/** El segundo factor es obligatorio para el admin y para el superadmin. */
export function needsTwoFactor(identity: Pick<StaffIdentity, "isSuperadmin" | "roleKey">): boolean {
  return identity.isSuperadmin || identity.roleKey === ADMIN_ROLE_KEY;
}

/** Recarga la identidad ya verificada (para los pasos siguientes del ingreso). */
export async function loadStaffIdentity(
  db: Database,
  userId: string,
): Promise<StaffIdentity | null> {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user || user.status !== "active") return null;
  if (user.isSuperadmin) {
    return {
      userId,
      staffMemberId: null,
      isSuperadmin: true,
      email: user.email,
      name: user.name,
      roleKey: null,
      mustChangePassword: user.mustChangePassword,
    };
  }
  const [row] = await db
    .select({ member: staffMembers, roleKey: roles.key })
    .from(staffMembers)
    .innerJoin(roles, eq(roles.id, staffMembers.roleId))
    .where(eq(staffMembers.userId, userId))
    .limit(1);
  if (!row || !row.member.isActive || row.member.archivedAt) return null;
  return {
    userId,
    staffMemberId: row.member.id,
    isSuperadmin: false,
    email: user.email,
    name: `${row.member.firstName} ${row.member.lastName}`,
    roleKey: row.roleKey,
    mustChangePassword: row.member.mustChangePassword,
  };
}

export class PasswordError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PasswordError";
  }
}

/** Cambia la contraseña (la persona o el superadmin), apaga la marca de "cambiar" y corta las demás sesiones. */
export async function changePassword(
  db: Database,
  params: { userId: string; newPassword: string; security: SecurityConfig; keepSessionId?: string },
): Promise<void> {
  if (params.newPassword.length < params.security.passwordMinLength) {
    throw new PasswordError(
      `La contraseña tiene que tener al menos ${params.security.passwordMinLength} caracteres.`,
    );
  }
  const hash = await hashPassword(params.newPassword);
  await withTransaction(
    async (tx) => {
      const [account] = await tx
        .select()
        .from(accounts)
        .where(and(eq(accounts.userId, params.userId), eq(accounts.providerId, "credential")))
        .limit(1);
      if (!account) throw new PasswordError("Esta cuenta no tiene contraseña.");
      await tx.update(accounts).set({ password: hash }).where(eq(accounts.id, account.id));
      await tx.update(users).set({ mustChangePassword: false }).where(eq(users.id, params.userId));
      await tx
        .update(staffMembers)
        .set({ mustChangePassword: false })
        .where(eq(staffMembers.userId, params.userId));
    },
    { db },
  );
  await endSessionsOfUser(db, params.userId, params.keepSessionId);
}

/** Crea el usuario de ingreso de una persona del personal con una contraseña temporal (D14). Se muestra UNA vez. */
export async function createStaffLogin(
  tx: DbExecutor,
  params: { email: string; name: string },
): Promise<{ userId: string; temporaryPassword: string }> {
  const email = params.email.trim().toLowerCase();
  const [existing] = await tx
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  if (existing) throw new PasswordError("Ese email ya tiene una cuenta. Usá otro email.");
  const userId = newId();
  const temporaryPassword = generateTemporaryPassword();
  const now = nowUtc();
  await tx.insert(users).values({
    id: userId,
    name: params.name,
    email,
    emailVerified: true,
    createdAt: now,
    updatedAt: now,
  });
  await tx.insert(accounts).values({
    id: newId(),
    accountId: userId,
    providerId: "credential",
    userId,
    password: await hashPassword(temporaryPassword),
    createdAt: now,
    updatedAt: now,
  });
  return { userId, temporaryPassword };
}

/** Pone una contraseña temporal nueva (alguien de nivel mayor la genera; se muestra una vez). */
export async function resetPasswordToTemporary(db: Database, userId: string): Promise<string> {
  const temporaryPassword = generateTemporaryPassword();
  const hash = await hashPassword(temporaryPassword);
  await withTransaction(
    async (tx) => {
      await tx
        .update(accounts)
        .set({ password: hash })
        .where(and(eq(accounts.userId, userId), eq(accounts.providerId, "credential")));
      await tx
        .update(staffMembers)
        .set({ mustChangePassword: true })
        .where(eq(staffMembers.userId, userId));
    },
    { db },
  );
  await endSessionsOfUser(db, userId);
  return temporaryPassword;
}

// ---- Segundo factor ----

export async function hasTwoFactor(db: Database, userId: string): Promise<boolean> {
  const [row] = await db
    .select({ enabledAt: twoFactors.enabledAt })
    .from(twoFactors)
    .where(eq(twoFactors.userId, userId))
    .limit(1);
  return Boolean(row?.enabledAt);
}

/** Empieza (o reinicia, si todavía no se confirmó) la configuración del segundo factor. Devuelve el secreto para la aplicación. */
export async function beginTwoFactorSetup(
  db: Database,
  instanceSecret: string,
  userId: string,
): Promise<{ secret: string }> {
  const [existing] = await db
    .select()
    .from(twoFactors)
    .where(eq(twoFactors.userId, userId))
    .limit(1);
  if (existing?.enabledAt) throw new PasswordError("El segundo factor ya está activado.");
  const secret = generateTotpSecret();
  const values = {
    secretEncrypted: encryptSecret(secret, instanceSecret),
    lastUsedStep: null,
    backupCodeHashes: [] as string[],
  };
  if (existing) await db.update(twoFactors).set(values).where(eq(twoFactors.id, existing.id));
  else await db.insert(twoFactors).values({ id: newId(), userId, ...values });
  return { secret };
}

/** Confirma el segundo factor con un primer código y devuelve los códigos de respaldo (se muestran UNA vez). */
export async function confirmTwoFactorSetup(
  db: Database,
  instanceSecret: string,
  userId: string,
  code: string,
  now: Date = nowUtc(),
): Promise<{ backupCodes: string[] } | null> {
  const [row] = await db.select().from(twoFactors).where(eq(twoFactors.userId, userId)).limit(1);
  if (!row || row.enabledAt) return null;
  const step = verifyTotp(decryptSecret(row.secretEncrypted, instanceSecret), code, now);
  if (step === null) return null;
  const backupCodes = generateBackupCodes();
  await db
    .update(twoFactors)
    .set({
      enabledAt: now,
      lastUsedStep: step,
      backupCodeHashes: backupCodes.map((c) => sha256(c.replace("-", ""))),
    })
    .where(eq(twoFactors.id, row.id));
  return { backupCodes };
}

/** Verifica un código de la aplicación (que no se haya usado) o un código de respaldo (que se gasta). */
export async function verifyTwoFactor(
  db: Database,
  instanceSecret: string,
  userId: string,
  code: string,
  now: Date = nowUtc(),
): Promise<boolean> {
  const [row] = await db.select().from(twoFactors).where(eq(twoFactors.userId, userId)).limit(1);
  if (!row?.enabledAt) return false;
  const cleaned = code.trim().toUpperCase().replace(/\s/g, "");

  const step = verifyTotp(decryptSecret(row.secretEncrypted, instanceSecret), cleaned, now);
  if (step !== null) {
    // Un código no se reutiliza: el paso tiene que ser mayor al último aceptado.
    if (row.lastUsedStep !== null && step <= row.lastUsedStep) return false;
    const [update] = await db
      .update(twoFactors)
      .set({ lastUsedStep: step })
      .where(and(eq(twoFactors.id, row.id)));
    return (update as unknown as { affectedRows: number }).affectedRows > 0;
  }

  const hash = sha256(cleaned.replace("-", ""));
  if (row.backupCodeHashes.includes(hash)) {
    await db
      .update(twoFactors)
      .set({ backupCodeHashes: row.backupCodeHashes.filter((h) => h !== hash) })
      .where(eq(twoFactors.id, row.id));
    return true;
  }
  return false;
}

/** Reinicia el segundo factor de una persona (alguien de nivel mayor; queda auditado). La persona lo configura de nuevo en su próximo ingreso. */
export async function resetTwoFactor(db: Database, userId: string): Promise<boolean> {
  const [removed] = await db.delete(twoFactors).where(eq(twoFactors.userId, userId));
  return (removed as unknown as { affectedRows: number }).affectedRows > 0;
}
