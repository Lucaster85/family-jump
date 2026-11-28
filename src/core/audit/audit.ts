import type { Transaction } from "../db/client";
import { auditLog } from "../db/schema";
import { nowUtc } from "../dates";
import { newId } from "../ids";
import { redactSensitive } from "./redact";

export type AuditActor =
  | { type: "staff"; staffMemberId: string }
  | { type: "superadmin"; userId: string }
  | { type: "customer"; userId: string }
  | { type: "system" };

export interface AuditEntry {
  actor: AuditActor;
  /** Qué se hizo, en forma `entidad.acción` (por ejemplo `staff.role_changed`). */
  action: string;
  entityType: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
  reason?: string | null;
  /** Quien autorizó con su PIN en el momento. */
  authorizedByStaffMemberId?: string | null;
  locationId?: string | null;
  deviceId?: string | null;
  ip?: string | null;
}

/**
 * Registra una acción sensible. Recibe una TRANSACCIÓN, no la conexión: se llama dentro de la misma
 * transacción que el cambio, así que si el cambio falla no queda auditoría y viceversa.
 * Nunca guarda contraseñas, PIN, claves ni códigos (`redactSensitive`). No existe ninguna función
 * para modificar o borrar el registro.
 */
export async function audit(tx: Transaction, entry: AuditEntry): Promise<string> {
  const id = newId();
  await tx.insert(auditLog).values({
    id,
    actorType: entry.actor.type,
    actorStaffMemberId: entry.actor.type === "staff" ? entry.actor.staffMemberId : null,
    actorUserId:
      entry.actor.type === "superadmin" || entry.actor.type === "customer"
        ? entry.actor.userId
        : null,
    authorizedByStaffMemberId: entry.authorizedByStaffMemberId ?? null,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId ?? null,
    before: entry.before === undefined ? null : redactSensitive(entry.before),
    after: entry.after === undefined ? null : redactSensitive(entry.after),
    reason: entry.reason?.slice(0, 500) ?? null,
    locationId: entry.locationId ?? null,
    deviceId: entry.deviceId ?? null,
    ip: entry.ip ?? null,
    createdAt: nowUtc(),
  });
  return id;
}

/** Quién actúa en el registro, a partir de lo que devolvió `authorize`: la persona del personal o, para el superadmin, su usuario. */
export function auditActorOf(actor: {
  staffMemberId: string | null;
  userId: string | null;
}): AuditActor {
  if (actor.staffMemberId) return { type: "staff", staffMemberId: actor.staffMemberId };
  if (actor.userId) return { type: "superadmin", userId: actor.userId };
  return { type: "system" };
}
