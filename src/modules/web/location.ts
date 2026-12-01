import { and, asc, eq, isNull } from "drizzle-orm";
import type { DbExecutor } from "@/core/db/client";
import { businessHours, locations } from "@/core/db/schema";

export interface PrimaryLocation {
  address: string | null;
  phone: string | null;
  /** Horario habitual de la semana: 1 = lunes … 7 = domingo. */
  ranges: { weekday: number; opensAt: string; closesAt: string }[];
}

/**
 * La sede que muestra la web: la primera sede activa (por nombre), con su horario habitual. Con varias
 * sedes, el diseño se define con el cliente. `null` si todavía no hay ninguna.
 */
export async function loadPrimaryLocation(db: DbExecutor): Promise<PrimaryLocation | null> {
  const [location] = await db
    .select({ id: locations.id, address: locations.address, phone: locations.phone })
    .from(locations)
    .where(and(eq(locations.isActive, true), isNull(locations.archivedAt)))
    .orderBy(asc(locations.name))
    .limit(1);
  if (!location) return null;
  const ranges = await db
    .select({
      weekday: businessHours.weekday,
      opensAt: businessHours.opensAt,
      closesAt: businessHours.closesAt,
    })
    .from(businessHours)
    .where(eq(businessHours.locationId, location.id));
  return { address: location.address, phone: location.phone, ranges };
}
