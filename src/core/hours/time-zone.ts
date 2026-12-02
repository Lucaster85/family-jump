import { and, asc, eq, isNull } from "drizzle-orm";
import { DEFAULT_TIME_ZONE } from "../dates";
import type { DbExecutor } from "../db/client";
import { locations } from "../db/schema";

/** Zona horaria del negocio: la de la primera sede activa, o la de Argentina si no hay ninguna. */
export async function businessTimeZone(db: DbExecutor): Promise<string> {
  const [location] = await db
    .select({ timezone: locations.timezone })
    .from(locations)
    .where(and(eq(locations.isActive, true), isNull(locations.archivedAt)))
    .orderBy(asc(locations.name))
    .limit(1);
  return location?.timezone ?? DEFAULT_TIME_ZONE;
}
