import { and, asc, eq, isNull } from "drizzle-orm";
import { nowUtc } from "../dates";
import type { DbExecutor } from "../db/client";
import { businessHours, holidays, locations, priceRules, productVariants } from "../db/schema";
import { newId } from "../ids";
import type { PriceRuleData } from "../pricing/price";
import { buildWeekMap, addDays, mapHours, weekStartOf } from "../pricing/week-map";
import type { HolidayMode } from "../pricing/window";
import { CatalogError, checkReorder } from "./categories";
import { describeRule, MAX_PRICE_RULES, type PriceRuleInput } from "./price-rules";
import { addHistory, requireActiveProduct, type ProductScope } from "./product-service";

/**
 * Reglas de precio en la base (plan de la etapa 3, paso CA4). Cada alta, cambio y baja agrega una fila
 * al historial en la misma transacción (R11).
 */

/** Sedes activas y no archivadas, por nombre. El selector de sede aparece solo si hay más de una (R2). */
export async function listActiveLocations(db: DbExecutor) {
  return db
    .select({ id: locations.id, name: locations.name })
    .from(locations)
    .where(and(eq(locations.isActive, true), isNull(locations.archivedAt)))
    .orderBy(asc(locations.name));
}

async function lockedRules(db: DbExecutor, productId: string) {
  return db
    .select()
    .from(priceRules)
    .where(and(eq(priceRules.productId, productId), isNull(priceRules.archivedAt)))
    .orderBy(asc(priceRules.position))
    .for("update");
}

async function ruleContext(db: DbExecutor, input: PriceRuleInput, productId: string) {
  const active = await listActiveLocations(db);
  let locationName: string | null = null;
  if (input.locationId) {
    const location = active.find((l) => l.id === input.locationId);
    if (!location) throw new CatalogError("location_not_found", "La sede elegida no está activa.");
    locationName = location.name;
  }
  let variantName: string | null = null;
  if (input.productVariantId) {
    const [variant] = await db
      .select({ name: productVariants.name })
      .from(productVariants)
      .where(
        and(
          eq(productVariants.id, input.productVariantId),
          eq(productVariants.productId, productId),
          isNull(productVariants.archivedAt),
        ),
      )
      .limit(1);
    if (!variant)
      throw new CatalogError("variant_not_found", "Esa modalidad no es de este producto.");
    variantName = variant.name;
  }
  return {
    summary: describeRule(input, {
      variantName,
      locationName,
      showLocation: active.length > 1,
    }),
  };
}

function ruleColumns(input: PriceRuleInput) {
  return {
    name: input.name,
    locationId: input.locationId,
    productVariantId: input.productVariantId,
    weekdays: input.weekdays,
    timeFrom: input.timeFrom,
    timeTo: input.timeTo,
    dateFrom: input.dateFrom,
    dateTo: input.dateTo,
    holidayMode: input.holidayMode,
    price: input.price,
  };
}

/** Crea una regla (al final de la lista) o la edita. Devuelve su identificador. */
export async function savePriceRule(
  db: DbExecutor,
  productId: string,
  input: PriceRuleInput,
  scope: ProductScope,
  ruleId?: string,
): Promise<string> {
  await requireActiveProduct(db, productId, scope);
  const rules = await lockedRules(db, productId);
  if (ruleId && !rules.some((rule) => rule.id === ruleId))
    throw new CatalogError("rule_not_found", "Esa regla no es de este producto.");
  if (!ruleId && rules.length >= MAX_PRICE_RULES)
    throw new CatalogError(
      "too_many_rules",
      `Un producto tiene hasta ${MAX_PRICE_RULES} reglas de precio.`,
    );
  const { summary } = await ruleContext(db, input, productId);
  const id = ruleId ?? newId();
  if (ruleId) {
    await db.update(priceRules).set(ruleColumns(input)).where(eq(priceRules.id, ruleId));
  } else {
    await db.insert(priceRules).values({
      id,
      productId,
      ...ruleColumns(input),
      position: Math.max(0, ...rules.map((rule) => rule.position)) + 1,
    });
  }
  await addHistory(db, {
    productId,
    priceRuleId: id,
    productVariantId: input.productVariantId,
    change: ruleId ? "rule_updated" : "rule_created",
    price: input.price,
    summary,
  });
  return id;
}

export async function archivePriceRule(
  db: DbExecutor,
  productId: string,
  ruleId: string,
  scope: ProductScope,
) {
  await requireActiveProduct(db, productId, scope);
  const rule = (await lockedRules(db, productId)).find((r) => r.id === ruleId);
  if (!rule) throw new CatalogError("rule_not_found", "Esa regla no es de este producto.");
  await db.update(priceRules).set({ archivedAt: nowUtc() }).where(eq(priceRules.id, ruleId));
  const summary = await summaryOf(db, rule);
  await addHistory(db, {
    productId,
    priceRuleId: ruleId,
    productVariantId: rule.productVariantId,
    change: "rule_archived",
    price: null,
    summary,
  });
}

export async function reorderPriceRules(
  db: DbExecutor,
  productId: string,
  ids: readonly string[],
  scope: ProductScope,
) {
  await requireActiveProduct(db, productId, scope);
  const rules = await lockedRules(db, productId);
  checkReorder(
    rules.map((rule) => rule.id),
    ids,
  );
  for (const [index, ruleId] of ids.entries())
    await db
      .update(priceRules)
      .set({ position: index + 1 })
      .where(eq(priceRules.id, ruleId));
}

type RuleRow = typeof priceRules.$inferSelect;

/** El resumen de una regla guardada (aunque su variante o su sede ya estén archivadas). */
async function summaryOf(db: DbExecutor, row: RuleRow): Promise<string> {
  const [active, [variant], [location]] = await Promise.all([
    listActiveLocations(db),
    row.productVariantId
      ? db
          .select({ name: productVariants.name })
          .from(productVariants)
          .where(eq(productVariants.id, row.productVariantId))
      : Promise.resolve([]),
    row.locationId
      ? db.select({ name: locations.name }).from(locations).where(eq(locations.id, row.locationId))
      : Promise.resolve([]),
  ]);
  return describeRule(toData(row), {
    variantName: variant?.name ?? null,
    locationName: location?.name ?? null,
    showLocation: active.length > 1,
  });
}

/** Una fila de la base como la usa el cálculo (horas "HH:MM"). */
export function toData(row: RuleRow): PriceRuleData & { name: string; price: string } {
  return {
    id: row.id,
    name: row.name,
    locationId: row.locationId,
    productVariantId: row.productVariantId,
    weekdays: row.weekdays,
    timeFrom: row.timeFrom ? row.timeFrom.slice(0, 5) : null,
    timeTo: row.timeTo ? row.timeTo.slice(0, 5) : null,
    dateFrom: row.dateFrom,
    dateTo: row.dateTo,
    holidayMode: row.holidayMode as HolidayMode,
    price: row.price,
    position: row.position,
    archived: row.archivedAt !== null,
  };
}

/** Reglas no archivadas de un producto, en el orden de la lista, con su resumen. */
export async function listPriceRules(db: DbExecutor, productId: string) {
  const [rows, active, variants] = await Promise.all([
    db
      .select()
      .from(priceRules)
      .where(and(eq(priceRules.productId, productId), isNull(priceRules.archivedAt)))
      .orderBy(asc(priceRules.position)),
    listActiveLocations(db),
    db
      .select({ id: productVariants.id, name: productVariants.name })
      .from(productVariants)
      .where(eq(productVariants.productId, productId)),
  ]);
  const allLocations = await db.select({ id: locations.id, name: locations.name }).from(locations);
  return rows.map((row) => {
    const data = toData(row);
    return {
      ...data,
      summary: describeRule(data, {
        variantName: variants.find((v) => v.id === row.productVariantId)?.name ?? null,
        locationName: allLocations.find((l) => l.id === row.locationId)?.name ?? null,
        showLocation: active.length > 1,
      }),
    };
  });
}

/**
 * El mapa de la semana de un producto (R10): para la semana de `date`, una sede y una modalidad. Las
 * horas van del menor horario de apertura al mayor cierre de las sedes activas (08:00 a 24:00 sin
 * horarios).
 */
export async function loadWeekMap(
  db: DbExecutor,
  productId: string,
  options: { date: string; variantId: string | null; locationId: string | null },
  scope: ProductScope,
) {
  const product = await requireActiveProduct(db, productId, scope);
  const active = await listActiveLocations(db);
  const locationId = options.locationId ?? active[0]?.id ?? "";
  if (options.locationId && !active.some((l) => l.id === options.locationId))
    throw new CatalogError("location_not_found", "La sede elegida no está activa.");

  let variant: { id: string; price: string | null } | null = null;
  if (options.variantId) {
    const [row] = await db
      .select({ id: productVariants.id, price: productVariants.price })
      .from(productVariants)
      .where(
        and(
          eq(productVariants.id, options.variantId),
          eq(productVariants.productId, productId),
          isNull(productVariants.archivedAt),
        ),
      )
      .limit(1);
    if (!row) throw new CatalogError("variant_not_found", "Esa modalidad no es de este producto.");
    variant = row;
  }

  const monday = weekStartOf(options.date);
  const sunday = addDays(monday, 6);
  const [rules, hours, holidayRows] = await Promise.all([
    db
      .select()
      .from(priceRules)
      .where(and(eq(priceRules.productId, productId), isNull(priceRules.archivedAt))),
    active.length
      ? db
          .select({ opensAt: businessHours.opensAt, closesAt: businessHours.closesAt })
          .from(businessHours)
          .innerJoin(locations, eq(locations.id, businessHours.locationId))
          .where(and(eq(locations.isActive, true), isNull(locations.archivedAt)))
      : Promise.resolve([]),
    db.select({ date: holidays.date, name: holidays.name }).from(holidays),
  ]);
  const holidayMap = new Map(
    holidayRows.filter((h) => h.date >= monday && h.date <= sunday).map((h) => [h.date, h.name]),
  );
  return {
    weekStart: monday,
    hours: mapHours(hours),
    days: buildWeekMap({
      product: { basePrice: product.basePrice },
      variant,
      locationId,
      rules: rules.map(toData),
      date: options.date,
      holidays: holidayMap,
      hours: mapHours(hours),
    }),
  };
}
