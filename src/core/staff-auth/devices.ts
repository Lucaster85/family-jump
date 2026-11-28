import { and, desc, eq, isNull } from "drizzle-orm";
import type { Database } from "../db/client";
import { enrolledDevices, locations, staffSessions } from "../db/schema";
import { withTransaction } from "../db/transaction";
import { nowUtc } from "../dates";
import { newId } from "../ids";
import { hashToken, randomToken } from "./crypto";

export type DeviceRow = typeof enrolledDevices.$inferSelect;

/**
 * Enrola un puesto: crea la credencial propia del dispositivo (de larga duración, revocable). La
 * credencial se devuelve UNA vez para guardarla en una cookie que el navegador no puede leer; en la
 * base queda solo su hash. No hay una contraseña compartida del local que se pueda filtrar.
 */
export async function enrollDevice(
  db: Database,
  secret: string,
  params: { name: string; locationId: string },
): Promise<{ id: string; token: string }> {
  const [location] = await db
    .select({ id: locations.id })
    .from(locations)
    .where(eq(locations.id, params.locationId))
    .limit(1);
  if (!location) throw new Error("La sede no existe.");
  const id = newId();
  const token = randomToken();
  await db.insert(enrolledDevices).values({
    id,
    locationId: params.locationId,
    name: params.name,
    tokenHash: hashToken(token, secret),
  });
  return { id, token };
}

/** El puesto que corresponde a una credencial, o `null` si no existe o fue revocado. */
export async function resolveDevice(
  db: Database,
  secret: string,
  token: string | undefined | null,
  now: Date = nowUtc(),
): Promise<DeviceRow | null> {
  if (!token) return null;
  const [device] = await db
    .select()
    .from(enrolledDevices)
    .where(eq(enrolledDevices.tokenHash, hashToken(token, secret)))
    .limit(1);
  if (!device || device.revokedAt) return null;
  // Se anota el último uso como mucho una vez por minuto.
  if (!device.lastUsedAt || now.getTime() - device.lastUsedAt.getTime() > 60_000) {
    await db
      .update(enrolledDevices)
      .set({ lastUsedAt: now })
      .where(eq(enrolledDevices.id, device.id));
  }
  return device;
}

/** Revoca un puesto y corta sus sesiones. */
export async function revokeDevice(
  db: Database,
  deviceId: string,
  revokedBy: string | null,
  now: Date = nowUtc(),
): Promise<boolean> {
  return withTransaction(
    async (tx) => {
      const [device] = await tx
        .select()
        .from(enrolledDevices)
        .where(eq(enrolledDevices.id, deviceId))
        .limit(1);
      if (!device || device.revokedAt) return false;
      await tx
        .update(enrolledDevices)
        .set({ revokedAt: now, revokedBy })
        .where(eq(enrolledDevices.id, deviceId));
      await tx
        .update(staffSessions)
        .set({ endedAt: now })
        .where(and(eq(staffSessions.deviceId, deviceId), isNull(staffSessions.endedAt)));
      return true;
    },
    { db },
  );
}

export async function listDevices(db: Database) {
  return db
    .select({ device: enrolledDevices, locationName: locations.name })
    .from(enrolledDevices)
    .innerJoin(locations, eq(locations.id, enrolledDevices.locationId))
    .orderBy(desc(enrolledDevices.createdAt));
}
