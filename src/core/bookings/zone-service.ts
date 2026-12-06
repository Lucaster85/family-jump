import { and, asc, count, eq, gt, inArray, isNull } from "drizzle-orm";
import { checkReorder, CatalogError } from "../catalog/categories";
import { DEFAULT_TIME_ZONE, nowUtc } from "../dates";
import type { DbExecutor } from "../db/client";
import { jumpProducts, locations, products, slotTemplates, timeSlots, zones } from "../db/schema";
import { newId } from "../ids";
import { describeWindow, type HolidayMode } from "../pricing/window";
import { type JumpConfigInput } from "./jump";
import type { SlotTemplateData } from "./slots";
import {
  archiveZoneBlocker,
  BookingError,
  checkZoneName,
  MAX_SLOT_TEMPLATES,
  type SlotTemplateInput,
  type ZoneColor,
  type ZoneInput,
} from "./zones";

/**
 * Zonas, reglas de aforo y configuración de salto en la base (plan de la etapa 4, paso RS1). Cada
 * función de escritura bloquea la lista que toca (`FOR UPDATE`) para que dos cambios a la vez no dejen
 * posiciones repetidas.
 */

/** El orden de la lista no coincide: se convierte al error del módulo. */
function reorder(currentIds: readonly string[], nextIds: readonly string[]) {
  try {
    checkReorder(currentIds, nextIds);
  } catch (error) {
    if (error instanceof CatalogError) throw new BookingError(error.code, error.message);
    throw error;
  }
}

async function requireActiveLocation(db: DbExecutor, locationId: string) {
  const [location] = await db
    .select({ id: locations.id })
    .from(locations)
    .where(
      and(eq(locations.id, locationId), eq(locations.isActive, true), isNull(locations.archivedAt)),
    )
    .limit(1);
  if (!location) throw new BookingError("location_not_found", "La sede elegida no está activa.");
}

async function lockedZones(db: DbExecutor, locationId: string) {
  return db
    .select()
    .from(zones)
    .where(and(eq(zones.locationId, locationId), isNull(zones.archivedAt)))
    .orderBy(asc(zones.position))
    .for("update");
}

/** Una zona no archivada. */
export async function requireZone(db: DbExecutor, zoneId: string) {
  const [zone] = await db
    .select()
    .from(zones)
    .where(and(eq(zones.id, zoneId), isNull(zones.archivedAt)))
    .limit(1);
  if (!zone) throw new BookingError("zone_not_found", "Esa zona ya no existe.");
  return zone;
}

/** La zona horaria de una sede (define su fecha de negocio). */
export async function locationTimeZone(db: DbExecutor, locationId: string): Promise<string> {
  const [row] = await db
    .select({ timezone: locations.timezone })
    .from(locations)
    .where(eq(locations.id, locationId))
    .limit(1);
  return row?.timezone ?? DEFAULT_TIME_ZONE;
}

// ── Zonas ───────────────────────────────────────────────────────────────────

/** Crea una zona (al final de la lista de su sede) o la edita. Devuelve su identificador. */
export async function saveZone(db: DbExecutor, input: ZoneInput, zoneId?: string) {
  await requireActiveLocation(db, input.locationId);
  if (zoneId) {
    const current = await requireZone(db, zoneId);
    if (current.locationId !== input.locationId)
      throw new BookingError("location_change", "Una zona no cambia de sede.");
  }
  const list = await lockedZones(db, input.locationId);
  checkZoneName(input.name, list, zoneId);
  const columns = {
    name: input.name,
    capacity: input.capacity,
    turnoverMinutes: input.turnoverMinutes,
    color: input.color,
  };
  if (zoneId) {
    await db.update(zones).set(columns).where(eq(zones.id, zoneId));
    return zoneId;
  }
  const id = newId();
  await db.insert(zones).values({
    id,
    locationId: input.locationId,
    ...columns,
    position: Math.max(0, ...list.map((zone) => zone.position)) + 1,
  });
  return id;
}

/** Cuántos saltos no archivados usan la zona. */
async function jumpsOfZone(db: DbExecutor, zoneId: string): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(jumpProducts)
    .innerJoin(products, eq(products.id, jumpProducts.productId))
    .where(and(eq(jumpProducts.zoneId, zoneId), isNull(products.archivedAt)));
  return Number(row?.total ?? 0);
}

/** Franjas futuras de la zona que tienen reservas (no se archiva la zona). */
async function bookedFutureSlotsOf(db: DbExecutor, zoneId: string): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(timeSlots)
    .where(
      and(
        eq(timeSlots.zoneId, zoneId),
        gt(timeSlots.startsAt, nowUtc()),
        gt(timeSlots.occupied, 0),
      ),
    );
  return Number(row?.total ?? 0);
}

export async function archiveZone(db: DbExecutor, zoneId: string) {
  const zone = await requireZone(db, zoneId);
  await lockedZones(db, zone.locationId);
  const blocker = archiveZoneBlocker({
    jumps: await jumpsOfZone(db, zoneId),
    bookedFutureSlots: await bookedFutureSlotsOf(db, zoneId),
  });
  if (blocker) throw new BookingError("zone_in_use", blocker);
  await db.update(zones).set({ archivedAt: nowUtc() }).where(eq(zones.id, zoneId));
  return zone;
}

export async function reorderZones(db: DbExecutor, locationId: string, ids: readonly string[]) {
  const list = await lockedZones(db, locationId);
  reorder(
    list.map((zone) => zone.id),
    ids,
  );
  for (const [index, id] of ids.entries())
    await db
      .update(zones)
      .set({ position: index + 1 })
      .where(eq(zones.id, id));
}

/** Zonas no archivadas de una sede, en orden, con cuántos saltos las usan. */
export async function listZones(db: DbExecutor, locationId: string) {
  const rows = await db
    .select()
    .from(zones)
    .where(and(eq(zones.locationId, locationId), isNull(zones.archivedAt)))
    .orderBy(asc(zones.position));
  const ids = rows.map((row) => row.id);
  const usage = ids.length
    ? await db
        .select({ zoneId: jumpProducts.zoneId, total: count() })
        .from(jumpProducts)
        .innerJoin(products, eq(products.id, jumpProducts.productId))
        .where(and(inArray(jumpProducts.zoneId, ids), isNull(products.archivedAt)))
        .groupBy(jumpProducts.zoneId)
    : [];
  return rows.map((row) => ({
    id: row.id,
    locationId: row.locationId,
    name: row.name,
    capacity: row.capacity,
    turnoverMinutes: row.turnoverMinutes,
    color: row.color as ZoneColor,
    position: row.position,
    jumps: Number(usage.find((u) => u.zoneId === row.id)?.total ?? 0),
  }));
}

// ── Reglas de aforo ─────────────────────────────────────────────────────────

async function lockedTemplates(db: DbExecutor, zoneId: string) {
  return db
    .select()
    .from(slotTemplates)
    .where(and(eq(slotTemplates.zoneId, zoneId), isNull(slotTemplates.archivedAt)))
    .orderBy(asc(slotTemplates.position))
    .for("update");
}

function templateColumns(input: SlotTemplateInput) {
  return {
    name: input.name,
    weekdays: input.weekdays,
    timeFrom: input.timeFrom,
    timeTo: input.timeTo,
    dateFrom: input.dateFrom,
    dateTo: input.dateTo,
    holidayMode: input.holidayMode,
    capacity: input.capacity,
    turnoverMinutes: input.turnoverMinutes,
  };
}

/** Crea una regla (al final de la lista de la zona) o la edita. */
export async function saveSlotTemplate(
  db: DbExecutor,
  zoneId: string,
  input: SlotTemplateInput,
  templateId?: string,
) {
  const zone = await requireZone(db, zoneId);
  const list = await lockedTemplates(db, zoneId);
  if (templateId && !list.some((t) => t.id === templateId))
    throw new BookingError("template_not_found", "Esa regla no es de esta zona.");
  if (!templateId && list.length >= MAX_SLOT_TEMPLATES)
    throw new BookingError(
      "too_many_templates",
      `Una zona tiene hasta ${MAX_SLOT_TEMPLATES} reglas de aforo.`,
    );
  if (templateId) {
    await db
      .update(slotTemplates)
      .set(templateColumns(input))
      .where(eq(slotTemplates.id, templateId));
    return { id: templateId, zone };
  }
  const id = newId();
  await db.insert(slotTemplates).values({
    id,
    zoneId,
    ...templateColumns(input),
    position: Math.max(0, ...list.map((t) => t.position)) + 1,
  });
  return { id, zone };
}

export async function archiveSlotTemplate(db: DbExecutor, zoneId: string, templateId: string) {
  const zone = await requireZone(db, zoneId);
  const list = await lockedTemplates(db, zoneId);
  if (!list.some((t) => t.id === templateId))
    throw new BookingError("template_not_found", "Esa regla no es de esta zona.");
  await db
    .update(slotTemplates)
    .set({ archivedAt: nowUtc() })
    .where(eq(slotTemplates.id, templateId));
  return zone;
}

export async function reorderSlotTemplates(db: DbExecutor, zoneId: string, ids: readonly string[]) {
  const zone = await requireZone(db, zoneId);
  const list = await lockedTemplates(db, zoneId);
  reorder(
    list.map((t) => t.id),
    ids,
  );
  for (const [index, id] of ids.entries())
    await db
      .update(slotTemplates)
      .set({ position: index + 1 })
      .where(eq(slotTemplates.id, id));
  return zone;
}

type TemplateRow = typeof slotTemplates.$inferSelect;

/** Una fila de la base como la usa el cálculo (horas "HH:MM"). */
export function toTemplateData(row: TemplateRow): SlotTemplateData {
  return {
    id: row.id,
    name: row.name,
    weekdays: row.weekdays,
    timeFrom: row.timeFrom ? row.timeFrom.slice(0, 5) : null,
    timeTo: row.timeTo ? row.timeTo.slice(0, 5) : null,
    dateFrom: row.dateFrom,
    dateTo: row.dateTo,
    holidayMode: row.holidayMode as HolidayMode,
    capacity: row.capacity,
    turnoverMinutes: row.turnoverMinutes,
    position: row.position,
    archived: row.archivedAt !== null,
  };
}

/** "80 lugares · recambio 15 min", "Recambio 15 min", "100 lugares". */
export function describeTemplateValues(template: {
  capacity: number | null;
  turnoverMinutes: number | null;
}): string {
  const parts: string[] = [];
  if (template.capacity !== null)
    parts.push(
      `${template.capacity.toLocaleString("es-AR")} ${template.capacity === 1 ? "lugar" : "lugares"}`,
    );
  if (template.turnoverMinutes !== null) parts.push(`recambio ${template.turnoverMinutes} min`);
  const text = parts.join(" · ");
  return text.replace(/^./, (c) => c.toUpperCase());
}

/** Reglas no archivadas de una zona, en orden, con su resumen. */
export async function listSlotTemplates(db: DbExecutor, zoneId: string) {
  const rows = await db
    .select()
    .from(slotTemplates)
    .where(and(eq(slotTemplates.zoneId, zoneId), isNull(slotTemplates.archivedAt)))
    .orderBy(asc(slotTemplates.position));
  return rows.map((row) => {
    const data = toTemplateData(row);
    return {
      ...data,
      summary: describeWindow(data),
      values: describeTemplateValues(data),
    };
  });
}

// ── Configuración de salto ──────────────────────────────────────────────────

/** Guarda (crea o reemplaza) la configuración de salto de un producto `timed_service`. */
export async function saveJumpConfig(db: DbExecutor, productId: string, input: JumpConfigInput) {
  const [product] = await db
    .select({ id: products.id, type: products.type, archivedAt: products.archivedAt })
    .from(products)
    .where(eq(products.id, productId))
    .limit(1)
    .for("update");
  if (!product || product.archivedAt)
    throw new BookingError("product_not_found", "Ese producto ya no se vende.");
  if (product.type !== "timed_service")
    throw new BookingError("not_a_jump", "Solo los saltos se configuran con su zona y sus horas.");
  await requireZone(db, input.zoneId);
  const columns = {
    zoneId: input.zoneId,
    slotCount: input.slotCount,
    personsPerUnit: input.personsPerUnit,
    requiresConsent: input.requiresConsent,
    arrivalMinutes: input.arrivalMinutes,
    minAge: input.minAge,
    maxAge: input.maxAge,
  };
  const [current] = await db
    .select({ id: jumpProducts.id })
    .from(jumpProducts)
    .where(eq(jumpProducts.productId, productId))
    .limit(1);
  if (current) {
    await db.update(jumpProducts).set(columns).where(eq(jumpProducts.id, current.id));
    return current.id;
  }
  const id = newId();
  await db.insert(jumpProducts).values({ id, productId, ...columns });
  return id;
}

/** La configuración de salto de un producto, o `null`. */
export async function getJumpConfig(db: DbExecutor, productId: string) {
  const [row] = await db
    .select()
    .from(jumpProducts)
    .where(eq(jumpProducts.productId, productId))
    .limit(1);
  return row ?? null;
}

/** De una lista de productos, cuáles tienen la configuración de salto. */
export async function configuredJumpIds(
  db: DbExecutor,
  productIds: readonly string[],
): Promise<Set<string>> {
  if (productIds.length === 0) return new Set();
  const rows = await db
    .select({ productId: jumpProducts.productId })
    .from(jumpProducts)
    .where(inArray(jumpProducts.productId, [...productIds]));
  return new Set(rows.map((row) => row.productId));
}
