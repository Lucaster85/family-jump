import { businessDate, localTime } from "../dates";
import { minutesOf } from "../hours/rules";
import { toDbMoney } from "../money";
import { matchesDay, matchesTime, type UseWindow } from "./window";

/**
 * Precio que se aplica (plan de la etapa 3, sección 4.2). Función pura.
 *
 * Recorre las reglas **no archivadas** del producto **en el orden de la lista** y se queda con la
 * primera que cumple sede, modalidad, fechas, día (con su feriado) y hora. Sin regla: el precio de la
 * variante; si no tiene, el precio base. La hora que cuenta es la del inicio del uso (o la de la compra).
 */

export interface PriceRuleData extends UseWindow {
  id: string;
  name: string;
  /** Vacío: todas las sedes. */
  locationId: string | null;
  /** Vacío: todas las modalidades. */
  productVariantId: string | null;
  price: string;
  position: number;
  archived?: boolean;
}

export type PriceSource = "rule" | "variant" | "base";

export interface UnitPrice {
  price: string;
  source: PriceSource;
  ruleId: string | null;
  ruleName: string | null;
}

export interface PriceContext {
  product: { basePrice: string };
  /** La variante pedida (si la hay) y su precio propio. */
  variant?: { id: string; price: string | null } | null;
  /** La sede de la venta. */
  locationId: string;
  rules: readonly PriceRuleData[];
}

/** Las reglas que pueden valer para esta sede y esta modalidad, en el orden de la lista. */
export function applicableRules(context: PriceContext): PriceRuleData[] {
  const variantId = context.variant?.id ?? null;
  return context.rules
    .filter(
      (rule) =>
        !rule.archived &&
        (rule.locationId === null || rule.locationId === context.locationId) &&
        (rule.productVariantId === null || rule.productVariantId === variantId),
    )
    .sort((a, b) => a.position - b.position);
}

/** Lo que vale sin regla: el precio de la variante o, si no tiene, el base. */
export function fallbackPrice(context: PriceContext): UnitPrice {
  const variantPrice = context.variant?.price ?? null;
  return variantPrice !== null
    ? { price: toDbMoney(variantPrice), source: "variant", ruleId: null, ruleName: null }
    : { price: toDbMoney(context.product.basePrice), source: "base", ruleId: null, ruleName: null };
}

/** Precio para una fecha y un minuto del día **del negocio** (ya convertidos). */
export function priceAtLocal(
  context: PriceContext,
  at: { date: string; minute: number; isHoliday: boolean },
  rules: readonly PriceRuleData[] = applicableRules(context),
): UnitPrice {
  const rule = rules.find(
    (candidate) =>
      matchesDay(candidate, at.date, at.isHoliday) && matchesTime(candidate, at.minute),
  );
  if (rule)
    return { price: toDbMoney(rule.price), source: "rule", ruleId: rule.id, ruleName: rule.name };
  return fallbackPrice(context);
}

/**
 * `resolveUnitPrice` de la sección 4.2: pasa `at` (UTC) a la fecha y la hora del negocio y devuelve el
 * precio por unidad y de dónde sale. `holidays` son las fechas ("AAAA-MM-DD") cargadas como feriado.
 */
export function resolveUnitPrice(
  input: PriceContext & { at: Date; holidays: ReadonlySet<string>; timeZone: string },
): UnitPrice {
  const date = businessDate(input.at, input.timeZone);
  const minute = minutesOf(localTime(input.at, input.timeZone));
  return priceAtLocal(input, { date, minute, isHoliday: input.holidays.has(date) });
}
