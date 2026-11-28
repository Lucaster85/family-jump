import { and, eq, isNull } from "drizzle-orm";
import type { StaffSession } from "../auth/authorize";
import type { Database } from "../db/client";
import {
  enrolledDevices,
  roles,
  staffMemberLocations,
  staffMembers,
  staffSessions,
  users,
} from "../db/schema";
import { nowUtc } from "../dates";
import { newId } from "../ids";
import { hashToken, randomToken } from "./crypto";

/** Los valores de seguridad de la instalación (`business.security`, D5). */
export interface SecurityConfig {
  pinMinLength: number;
  pinMaxLength: number;
  pinMaxFailedAttempts: number;
  pinLockMinutes: number;
  stationMaxFailedAttempts: number;
  stationWindowMinutes: number;
  stationLockMinutes: number;
  operatorIdleMinutes: number;
  sessionHours: number;
  sessionIdleMinutes: number;
  passwordMinLength: number;
}

export interface ResolvedStaffSession {
  session: StaffSession;
  sessionId: string;
  roleKey: string | null;
  deviceId: string | null;
  staffMemberName: string | null;
}

/**
 * Crea una sesión del personal y devuelve su credencial (una vez; en la base queda el hash).
 * Con contraseña: 12 horas y 30 minutos sin uso. Operador con PIN: se cierra a los 5 minutos sin uso.
 */
export async function createStaffSession(
  db: Database,
  secret: string,
  security: SecurityConfig,
  params: {
    staffMemberId: string | null;
    userId: string | null;
    method: "password" | "pin";
    deviceId?: string | null;
    ip?: string | null;
    userAgent?: string | null;
  },
  now: Date = nowUtc(),
): Promise<{ id: string; token: string }> {
  const id = newId();
  const token = randomToken();
  await db.insert(staffSessions).values({
    id,
    tokenHash: hashToken(token, secret),
    staffMemberId: params.staffMemberId,
    userId: params.userId,
    method: params.method,
    deviceId: params.deviceId ?? null,
    ip: params.ip?.slice(0, 64) ?? null,
    userAgent: params.userAgent?.slice(0, 500) ?? null,
    lastActivityAt: now,
    expiresAt: new Date(now.getTime() + security.sessionHours * 3_600_000),
    createdAt: now,
  });
  return { id, token };
}

/**
 * Resuelve una credencial en una sesión vigente, o `null`. Se cierra sola si venció, si pasó el
 * tiempo sin uso, si el puesto fue revocado o si la persona dejó de estar activa. Cada uso renueva
 * el "sin uso". Se calcula en cada pedido: sin caché.
 */
export async function resolveStaffSession(
  db: Database,
  secret: string,
  security: SecurityConfig,
  token: string | undefined | null,
  now: Date = nowUtc(),
): Promise<ResolvedStaffSession | null> {
  if (!token) return null;
  const [row] = await db
    .select()
    .from(staffSessions)
    .where(eq(staffSessions.tokenHash, hashToken(token, secret)))
    .limit(1);
  if (!row || row.endedAt) return null;

  const end = async () => {
    await db.update(staffSessions).set({ endedAt: now }).where(eq(staffSessions.id, row.id));
    return null;
  };

  if (row.expiresAt.getTime() <= now.getTime()) return end();
  const idleMinutes =
    row.method === "pin" ? security.operatorIdleMinutes : security.sessionIdleMinutes;
  if (now.getTime() - row.lastActivityAt.getTime() > idleMinutes * 60_000) return end();

  if (row.method === "pin") {
    const [device] = await db
      .select({ revokedAt: enrolledDevices.revokedAt })
      .from(enrolledDevices)
      .where(eq(enrolledDevices.id, row.deviceId ?? ""))
      .limit(1);
    if (!device || device.revokedAt) return end();
  }

  let roleKey: string | null = null;
  let name: string | null = null;
  let locationIds: string[] = [];
  let isSuperadmin = false;

  if (row.staffMemberId) {
    const [member] = await db
      .select({
        isActive: staffMembers.isActive,
        archivedAt: staffMembers.archivedAt,
        roleKey: roles.key,
        first: staffMembers.firstName,
        last: staffMembers.lastName,
      })
      .from(staffMembers)
      .innerJoin(roles, eq(roles.id, staffMembers.roleId))
      .where(eq(staffMembers.id, row.staffMemberId))
      .limit(1);
    if (!member || !member.isActive || member.archivedAt) return end();
    roleKey = member.roleKey;
    name = `${member.first} ${member.last}`;
    locationIds = (
      await db
        .select({ id: staffMemberLocations.locationId })
        .from(staffMemberLocations)
        .where(eq(staffMemberLocations.staffMemberId, row.staffMemberId))
    ).map((l) => l.id);
  } else if (row.userId) {
    const [user] = await db
      .select({ isSuperadmin: users.isSuperadmin, status: users.status, name: users.name })
      .from(users)
      .where(eq(users.id, row.userId))
      .limit(1);
    if (!user || !user.isSuperadmin || user.status !== "active") return end();
    isSuperadmin = true;
    name = user.name;
  } else {
    return end();
  }

  await db.update(staffSessions).set({ lastActivityAt: now }).where(eq(staffSessions.id, row.id));
  return {
    sessionId: row.id,
    roleKey,
    deviceId: row.deviceId,
    staffMemberName: name,
    session: {
      staffMemberId: row.staffMemberId,
      userId: row.userId,
      isSuperadmin,
      method: row.method === "pin" ? "pin" : "password",
      locationIds,
      deviceId: row.deviceId,
    },
  };
}

/** Cierra una sesión (cerrar sesión o cambiar de operador). */
export async function endStaffSession(
  db: Database,
  secret: string,
  token: string | undefined | null,
  now: Date = nowUtc(),
): Promise<void> {
  if (!token) return;
  await db
    .update(staffSessions)
    .set({ endedAt: now })
    .where(
      and(eq(staffSessions.tokenHash, hashToken(token, secret)), isNull(staffSessions.endedAt)),
    );
}

/** Corta todas las sesiones de una persona (por ejemplo, al cambiarle la contraseña o desactivarla). */
export async function endSessionsOfStaff(
  db: Database,
  staffMemberId: string,
  now: Date = nowUtc(),
): Promise<void> {
  await db
    .update(staffSessions)
    .set({ endedAt: now })
    .where(and(eq(staffSessions.staffMemberId, staffMemberId), isNull(staffSessions.endedAt)));
}

export async function endSessionsOfUser(
  db: Database,
  userId: string,
  exceptSessionId?: string,
  now: Date = nowUtc(),
): Promise<void> {
  const rows = await db
    .select({ id: staffSessions.id })
    .from(staffSessions)
    .where(and(eq(staffSessions.userId, userId), isNull(staffSessions.endedAt)));
  for (const row of rows) {
    if (row.id !== exceptSessionId)
      await db.update(staffSessions).set({ endedAt: now }).where(eq(staffSessions.id, row.id));
  }
}
