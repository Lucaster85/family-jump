import { businessDate, localTime } from "../dates";
import { minutesOf } from "../hours/rules";
import {
  compareMoney,
  isZeroMoney,
  percentOf,
  subMoney,
  sumMoney,
  toDbMoney,
  type Money,
} from "../money";
import { matchesDay, matchesTime, type UseWindow } from "./window";

/**
 * Motor de promociones (plan de la etapa 3, sección 4.3). Función pura, **por unidad** (R15): cada línea
 * se abre en unidades; las promociones se recorren en el orden de la lista; una que **no se suma** solo
 * toma unidades que ninguna otra tomó y las que toma ya no reciben otra; las que **se suman** se calculan
 * sobre lo que queda. Redondeo a dos decimales por unidad.
 */

export const MAX_UNITS = 1000;
export const MAX_LINE_QUANTITY = 500;

export type PromotionKind = "n_for_m" | "percent" | "amount" | "fixed_price";
export type SaleChannel = "web" | "pos";

export interface PromotionData {
  id: string;
  name: string;
  /** "2x1", "20 % menos"… (`promotionLabel`). */
  label: string;
  type: PromotionKind;
  buyQuantity: number | null;
  payQuantity: number | null;
  percent: string | null;
  amount: string | null;
  minQuantity: number | null;
  channelWeb: boolean;
  channelPos: boolean;
  /** Ventana de uso: `dateFrom`/`dateTo` son las fechas de la visita. */
  window: UseWindow;
  saleStartsAt: Date | null;
  saleEndsAt: Date | null;
  combinable: boolean;
  isActive: boolean;
  archived?: boolean;
  locationId: string | null;
  position: number;
  productIds: readonly string[];
}

export interface PromotionLineInput {
  productId: string;
  /** Entero de 1 a 500. */
  quantity: number;
  /** Precio por unidad (precio de lista más los recargos por unidad o por persona). */
  unitPrice: string;
  /** Inicio del uso; sin uso con hora, la compra. */
  useAt?: Date | null;
}

export interface LineDiscount {
  promotionId: string;
  label: string;
  name: string;
  amount: string;
}

export interface PromotionLineResult {
  unitPrice: string;
  quantity: number;
  /** Precio de lista × cantidad. */
  listTotal: string;
  discounts: LineDiscount[];
  total: string;
}

export interface PromotionsResult {
  lines: PromotionLineResult[];
  listTotal: string;
  discountTotal: string;
  total: string;
}

export class PromotionEngineError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "PromotionEngineError";
  }
}

interface Unit {
  line: number;
  index: number;
  productId: string;
  date: string;
  minute: number;
  isHoliday: boolean;
  remaining: Money;
  /** Promoción que la tomó sin sumarse con otras (ya no recibe otra). */
  lockedBy: string | null;
  takenBy: Set<string>;
  discounts: Map<string, Money>;
}

/** ¿La promoción puede aplicar en esta compra? Activa, sede, canal, ventana de venta y con productos. */
export function promotionApplies(
  promotion: PromotionData,
  context: { locationId: string; channel: SaleChannel; purchasedAt: Date },
): boolean {
  if (!promotion.isActive || promotion.archived || promotion.productIds.length === 0) return false;
  if (promotion.locationId !== null && promotion.locationId !== context.locationId) return false;
  if (context.channel === "web" ? !promotion.channelWeb : !promotion.channelPos) return false;
  if (promotion.saleStartsAt && context.purchasedAt < promotion.saleStartsAt) return false;
  if (promotion.saleEndsAt && context.purchasedAt >= promotion.saleEndsAt) return false;
  return true;
}

function discountFor(promotion: PromotionData, remaining: Money): Money | null {
  switch (promotion.type) {
    case "percent":
      return percentOf(remaining, promotion.percent ?? "0");
    case "amount": {
      const amount = promotion.amount ?? "0";
      return compareMoney(amount, remaining) < 0 ? toMoney(amount) : remaining;
    }
    case "fixed_price": {
      const difference = subMoney(remaining, promotion.amount ?? "0");
      return difference.isPositive() && !difference.isZero() ? difference : null;
    }
    default:
      return null;
  }
}

export function applyPromotions(input: {
  lines: readonly PromotionLineInput[];
  promotions: readonly PromotionData[];
  locationId: string;
  purchasedAt: Date;
  channel: SaleChannel;
  /** Fechas ("AAAA-MM-DD") cargadas como feriado. */
  holidays: ReadonlySet<string>;
  timeZone: string;
}): PromotionsResult {
  const totalUnits = input.lines.reduce((sum, line) => sum + line.quantity, 0);
  if (totalUnits > MAX_UNITS)
    throw new PromotionEngineError(
      "too_many_units",
      `Una compra tiene hasta ${MAX_UNITS} unidades.`,
    );

  // 1. Unidades.
  const units: Unit[] = [];
  input.lines.forEach((line, lineIndex) => {
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > MAX_LINE_QUANTITY)
      throw new PromotionEngineError(
        "invalid_quantity",
        `La cantidad va de 1 a ${MAX_LINE_QUANTITY}.`,
      );
    const at = line.useAt ?? input.purchasedAt;
    const date = businessDate(at, input.timeZone);
    const minute = minutesOf(localTime(at, input.timeZone));
    for (let index = 0; index < line.quantity; index++)
      units.push({
        line: lineIndex,
        index,
        productId: line.productId,
        date,
        minute,
        isHoliday: input.holidays.has(date),
        remaining: toMoney(line.unitPrice),
        lockedBy: null,
        takenBy: new Set(),
        discounts: new Map(),
      });
  });

  // 2. Promociones que valen, en el orden de la lista.
  const valid = input.promotions
    .filter((promotion) => promotionApplies(promotion, input))
    .sort((a, b) => a.position - b.position);

  for (const promotion of valid) {
    // 3. Unidades candidatas.
    const products = new Set(promotion.productIds);
    const candidates = units.filter(
      (unit) =>
        products.has(unit.productId) &&
        matchesDay(promotion.window, unit.date, unit.isHoliday) &&
        matchesTime(promotion.window, unit.minute) &&
        unit.lockedBy === null &&
        (promotion.combinable || unit.takenBy.size === 0),
    );
    if (candidates.length === 0) continue;

    const take = (unit: Unit, discount: Money | null) => {
      unit.takenBy.add(promotion.id);
      if (!promotion.combinable) unit.lockedBy = promotion.id;
      if (discount && !discount.isZero()) {
        unit.remaining = subMoney(unit.remaining, discount);
        unit.discounts.set(promotion.id, discount);
      }
    };

    if (promotion.type === "n_for_m") {
      // R16: de mayor a menor precio (empates: orden de línea y de unidad); en cada grupo de N, las N − M
      // más baratas salen gratis. Las que no completan un grupo quedan libres.
      const n = promotion.buyQuantity ?? 0;
      const m = promotion.payQuantity ?? 0;
      if (n < 2 || m < 1 || m >= n) continue;
      const sorted = [...candidates].sort(
        (a, b) => compareMoney(b.remaining, a.remaining) || a.line - b.line || a.index - b.index,
      );
      const groups = Math.floor(sorted.length / n);
      for (let group = 0; group < groups; group++) {
        const members = sorted.slice(group * n, group * n + n);
        members.forEach((unit, position) => take(unit, position >= m ? unit.remaining : null));
      }
      continue;
    }

    // 4. Mínimo.
    if (promotion.minQuantity !== null && candidates.length < promotion.minQuantity) continue;
    // 5 y 6. Descuento por unidad; sin descuento (precio fijo mayor o igual), la unidad no queda tomada.
    for (const unit of candidates) {
      const discount = discountFor(promotion, unit.remaining);
      if (discount && !discount.isZero()) take(unit, discount);
    }
  }

  // 7. Salida por línea y totales.
  const byId = new Map(input.promotions.map((p) => [p.id, p]));
  const lines = input.lines.map((line, lineIndex) => {
    const lineUnits = units.filter((unit) => unit.line === lineIndex);
    const listTotal = sumMoney(lineUnits.map(() => line.unitPrice));
    const perPromotion = new Map<string, Money[]>();
    for (const unit of lineUnits)
      for (const [id, amount] of unit.discounts)
        perPromotion.set(id, [...(perPromotion.get(id) ?? []), amount]);
    const discounts: LineDiscount[] = valid
      .filter((p) => perPromotion.has(p.id))
      .map((p) => ({
        promotionId: p.id,
        label: byId.get(p.id)!.label,
        name: p.name,
        amount: toDbMoney(sumMoney(perPromotion.get(p.id)!)),
      }));
    const discountTotal = sumMoney(discounts.map((d) => d.amount));
    const total = subMoney(listTotal, discountTotal);
    return {
      unitPrice: toDbMoney(line.unitPrice),
      quantity: line.quantity,
      listTotal: toDbMoney(listTotal),
      discounts,
      total: toDbMoney(total.isNegative() ? "0" : total),
    };
  });
  const listTotal = sumMoney(lines.map((l) => l.listTotal));
  const total = sumMoney(lines.map((l) => l.total));
  return {
    lines,
    listTotal: toDbMoney(listTotal),
    discountTotal: toDbMoney(subMoney(listTotal, total)),
    total: toDbMoney(total),
  };
}

function toMoney(value: string): Money {
  return sumMoney([value]);
}

/** Para las pruebas y la pantalla: ¿la compra tuvo algún descuento? */
export function hasDiscount(result: PromotionsResult): boolean {
  return !isZeroMoney(result.discountTotal);
}
