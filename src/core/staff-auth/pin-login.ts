import { and, eq } from "drizzle-orm";
import type { Database } from "../db/client";
import { enrolledDevices, staffMemberLocations, staffMembers } from "../db/schema";
import { nowUtc } from "../dates";
import { hashPin, validatePin, verifyPin } from "./pin";
import { createStaffSession, endSessionsOfStaff, type SecurityConfig } from "./sessions";
import type { DeviceRow } from "./devices";

export type PinLoginResult =
  | { kind: "ok"; token: string; sessionId: string }
  | { kind: "invalid" }
  | { kind: "person_locked"; until: Date }
  | { kind: "device_locked"; until: Date };

/** Personas de la sede de un puesto que pueden operar con PIN (activas y con PIN fijado). */
export async function listOperators(db: Database, device: DeviceRow) {
  const rows = await db
    .select({ id: staffMembers.id, first: staffMembers.firstName, last: staffMembers.lastName })
    .from(staffMembers)
    .innerJoin(staffMemberLocations, eq(staffMemberLocations.staffMemberId, staffMembers.id))
    .where(
      and(eq(staffMemberLocations.locationId, device.locationId), eq(staffMembers.isActive, true)),
    );
  const withPin = await db
    .select({ id: staffMembers.id, pinHash: staffMembers.pinHash })
    .from(staffMembers);
  const hasPin = new Set(withPin.filter((r) => r.pinHash).map((r) => r.id));
  return rows
    .filter((row) => hasPin.has(row.id))
    .map((row) => ({ id: row.id, name: `${row.first} ${row.last}` }))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
}

/**
 * Cuenta un PIN fallido: bloquea a la persona (5 fallidos, 15 minutos) y al puesto (15 fallidos
 * seguidos, 15 minutos). Los valores salen de la configuración de seguridad (D5).
 */
async function recordFailure(
  db: Database,
  staffMemberId: string,
  deviceId: string | null,
  security: SecurityConfig,
  now: Date,
) {
  const [member] = await db
    .select({ attempts: staffMembers.pinFailedAttempts })
    .from(staffMembers)
    .where(eq(staffMembers.id, staffMemberId))
    .limit(1);
  const attempts = (member?.attempts ?? 0) + 1;
  const lock = attempts >= security.pinMaxFailedAttempts;
  await db
    .update(staffMembers)
    .set({
      pinFailedAttempts: lock ? 0 : attempts,
      pinLockedUntil: lock ? new Date(now.getTime() + security.pinLockMinutes * 60_000) : undefined,
    })
    .where(eq(staffMembers.id, staffMemberId));

  if (deviceId) {
    const [device] = await db
      .select({ attempts: enrolledDevices.failedAttempts })
      .from(enrolledDevices)
      .where(eq(enrolledDevices.id, deviceId))
      .limit(1);
    const deviceAttempts = (device?.attempts ?? 0) + 1;
    const deviceLock = deviceAttempts >= security.stationMaxFailedAttempts;
    await db
      .update(enrolledDevices)
      .set({
        failedAttempts: deviceLock ? 0 : deviceAttempts,
        lockedUntil: deviceLock
          ? new Date(now.getTime() + security.stationLockMinutes * 60_000)
          : undefined,
      })
      .where(eq(enrolledDevices.id, deviceId));
  }
}

async function recordSuccess(db: Database, staffMemberId: string, deviceId: string | null) {
  await db
    .update(staffMembers)
    .set({ pinFailedAttempts: 0, pinLockedUntil: null })
    .where(eq(staffMembers.id, staffMemberId));
  if (deviceId)
    await db
      .update(enrolledDevices)
      .set({ failedAttempts: 0 })
      .where(eq(enrolledDevices.id, deviceId));
}

/**
 * Verifica el PIN de una persona EN un puesto enrolado. Fuera de un dispositivo enrolado el PIN no
 * sirve para nada: sin `device`, es inválido. Un PIN fallido cuenta para el bloqueo de esa persona
 * y del puesto.
 */
export async function verifyPinAtDevice(
  db: Database,
  security: SecurityConfig,
  params: { device: DeviceRow | null; staffMemberId: string; pin: string },
  now: Date = nowUtc(),
): Promise<
  { kind: "ok" } | Exclude<PinLoginResult, { kind: "ok"; token: string; sessionId: string }>
> {
  const { device } = params;
  if (!device) return { kind: "invalid" };
  if (device.lockedUntil && device.lockedUntil.getTime() > now.getTime())
    return { kind: "device_locked", until: device.lockedUntil };

  const [row] = await db
    .select({ member: staffMembers, inLocation: staffMemberLocations.locationId })
    .from(staffMembers)
    .leftJoin(
      staffMemberLocations,
      and(
        eq(staffMemberLocations.staffMemberId, staffMembers.id),
        eq(staffMemberLocations.locationId, device.locationId),
      ),
    )
    .where(eq(staffMembers.id, params.staffMemberId))
    .limit(1);
  const member = row?.member;
  // La persona tiene que estar activa, trabajar en la sede del puesto y tener un PIN.
  if (!member || !member.isActive || member.archivedAt || !row.inLocation || !member.pinHash) {
    await verifyPin(params.pin, null);
    return { kind: "invalid" };
  }
  if (member.pinLockedUntil && member.pinLockedUntil.getTime() > now.getTime())
    return { kind: "person_locked", until: member.pinLockedUntil };

  if (!(await verifyPin(params.pin, member.pinHash))) {
    await recordFailure(db, member.id, device.id, security, now);
    return { kind: "invalid" };
  }
  await recordSuccess(db, member.id, device.id);
  return { kind: "ok" };
}

/** Un operador elige su nombre e ingresa su PIN en un puesto: se abre su sesión con PIN (5 minutos sin uso). */
export async function loginWithPin(
  db: Database,
  instanceSecret: string,
  security: SecurityConfig,
  params: {
    device: DeviceRow | null;
    staffMemberId: string;
    pin: string;
    ip?: string | null;
    userAgent?: string | null;
  },
  now: Date = nowUtc(),
): Promise<PinLoginResult> {
  const result = await verifyPinAtDevice(db, security, params, now);
  if (result.kind !== "ok") return result;
  const created = await createStaffSession(
    db,
    instanceSecret,
    security,
    {
      staffMemberId: params.staffMemberId,
      userId: null,
      method: "pin",
      deviceId: params.device!.id,
      ip: params.ip,
      userAgent: params.userAgent,
    },
    now,
  );
  return { kind: "ok", token: created.token, sessionId: created.id };
}

/** Fija o reinicia el PIN de una persona (la persona misma o alguien con permiso y nivel mayor). Valida que no sea obvio. */
export async function setPin(
  db: Database,
  security: SecurityConfig,
  staffMemberId: string,
  pin: string,
): Promise<void> {
  const problem = validatePin(pin, {
    minLength: security.pinMinLength,
    maxLength: security.pinMaxLength,
  });
  if (problem) throw new Error(problem);
  const pinHash = await hashPin(pin);
  await db
    .update(staffMembers)
    .set({ pinHash, pinFailedAttempts: 0, pinLockedUntil: null })
    .where(eq(staffMembers.id, staffMemberId));
  await endSessionsOfStaff(db, staffMemberId);
}

/** Desbloquea a una persona (PIN). */
export async function unlockPin(db: Database, staffMemberId: string): Promise<void> {
  await db
    .update(staffMembers)
    .set({ pinFailedAttempts: 0, pinLockedUntil: null })
    .where(eq(staffMembers.id, staffMemberId));
}
