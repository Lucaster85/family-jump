import { z } from "zod";
import {
  compareMoney,
  formatMoney,
  isZeroMoney,
  mulMoney,
  percentOf,
  roundMoney,
  subMoney,
  sumMoney,
  toDbMoney,
} from "../money";
import type { ManualLineDiscount } from "./snapshot";

/**
 * Descuentos manuales (plan de la etapa 4, sección 4.5), después de las promociones. Pura.
 *
 * - Por **ítem** (una línea) o por **reserva** (todas las de primer nivel), en **porcentaje** (0,01 a 100)
 *   o **monto** (0,01 hasta lo que queda), con **motivo**.
 * - Base = lo que queda de la línea (o de la reserva). Primero los de ítem; el de reserva, sobre lo que
 *   quedó.
 * - Por reserva se reparte en proporción a lo que queda de cada línea, redondeando a dos decimales y
 *   dejando la diferencia en la última; las partes comparten `discount_group`.
 * - Porcentaje efectivo = monto / base × 100 (lo compara el tope del operador).
 * - Ningún total queda negativo; dos descuentos por reserva no se suman.
 */

export class DiscountError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "DiscountError";
  }
}

export const DISCOUNT_REASON_MAX = 200;

export const manualDiscountSchema = z
  .object({
    scope: z.enum(["item", "sale"]),
    /** Línea (desde 0) para un descuento por ítem. */
    lineIndex: z.number().int().min(0).max(50).nullable().default(null),
    kind: z.enum(["percent", "amount"]),
    value: z
      .string()
      .trim()
      .regex(/^\d{1,9}([.,]\d{1,2})?$/, "El valor no es válido")
      .transform((v) => v.replace(",", ".")),
    reason: z
      .string()
      .trim()
      .min(1, "Falta el motivo")
      .max(DISCOUNT_REASON_MAX, `El motivo tiene hasta ${DISCOUNT_REASON_MAX} caracteres`),
  })
  .superRefine((value, ctx) => {
    if (value.scope === "item" && value.lineIndex === null)
      ctx.addIssue({ code: "custom", path: ["lineIndex"], message: "Elegí la línea" });
    if (value.kind === "percent" && (Number(value.value) < 0.01 || Number(value.value) > 100))
      ctx.addIssue({ code: "custom", path: ["value"], message: "El porcentaje va de 0,01 a 100" });
    if (value.kind === "amount" && Number(value.value) < 0.01)
      ctx.addIssue({
        code: "custom",
        path: ["value"],
        message: "El monto tiene que ser mayor que cero",
      });
  });
export type ManualDiscountInput = z.infer<typeof manualDiscountSchema> & {
  /** Al recalcular, cada descuento conserva a quien lo autorizó. */
  authorizedBy?: string | null;
};

export interface DiscountResult {
  /** Las filas de `sale_discounts` (una por línea alcanzada). */
  manual: ManualLineDiscount[];
  /** Porcentaje efectivo de cada descuento pedido, en el mismo orden. */
  effectivePercents: number[];
  /** Monto de cada descuento pedido, en el mismo orden. */
  amounts: string[];
  /** Lo que queda de cada línea y el total. */
  lineTotals: string[];
  total: string;
}

/** "10 %" o "$ 5.000". */
export function discountLabel(discount: Pick<ManualDiscountInput, "kind" | "value">): string {
  return discount.kind === "percent"
    ? `Descuento ${Number(discount.value).toLocaleString("es-AR")} %`
    : `Descuento ${formatMoney(discount.value)}`;
}

export function applyManualDiscounts(params: {
  /** Lo que queda de cada línea de primer nivel después de las promociones. */
  lines: readonly { total: string }[];
  discounts: readonly ManualDiscountInput[];
  authorizedBy: string | null;
  /** Identificador para agrupar las partes de un descuento por reserva. */
  newGroupId: () => string;
}): DiscountResult {
  const remaining = params.lines.map((line) => roundMoney(line.total));
  const manual: ManualLineDiscount[] = [];
  const effective: number[] = new Array(params.discounts.length).fill(0);
  const amounts: string[] = new Array(params.discounts.length).fill("0.00");
  if (params.discounts.filter((d) => d.scope === "sale").length > 1)
    throw new DiscountError("two_sale_discounts", "Hay un solo descuento a toda la reserva.");

  const amountOf = (discount: ManualDiscountInput, base: ReturnType<typeof roundMoney>) => {
    if (discount.kind === "percent") return roundMoney(percentOf(base, discount.value));
    if (compareMoney(discount.value, base) > 0)
      throw new DiscountError(
        "amount_too_big",
        `El monto no puede superar lo que queda (${formatMoney(base)}).`,
      );
    return roundMoney(discount.value);
  };
  const percentText = (discount: ManualDiscountInput) =>
    discount.kind === "percent" ? toDbMoney(discount.value) : null;

  // Primero los de ítem.
  params.discounts.forEach((discount, index) => {
    if (discount.scope !== "item") return;
    const line = discount.lineIndex ?? -1;
    if (line < 0 || line >= remaining.length)
      throw new DiscountError("line_not_found", "Esa línea no es de esta reserva.");
    const base = remaining[line];
    if (isZeroMoney(base)) throw new DiscountError("nothing_left", "Esa línea ya está en cero.");
    const amount = amountOf(discount, base);
    effective[index] = Number(mulMoney(amount, "100").div(base).toFixed(2));
    amounts[index] = toDbMoney(amount);
    remaining[line] = subMoney(base, amount);
    manual.push({
      lineIndex: line,
      label: discountLabel(discount),
      percent: percentText(discount),
      amount: toDbMoney(amount),
      scope: "item",
      discountGroup: null,
      reason: discount.reason,
      authorizedBy: discount.authorizedBy ?? params.authorizedBy,
    });
  });

  // Después el de toda la reserva, repartido en proporción a lo que queda.
  params.discounts.forEach((discount, index) => {
    if (discount.scope !== "sale") return;
    const base = sumMoney(remaining);
    if (isZeroMoney(base)) throw new DiscountError("nothing_left", "La reserva ya está en cero.");
    const amount = amountOf(discount, base);
    effective[index] = Number(mulMoney(amount, "100").div(base).toFixed(2));
    amounts[index] = toDbMoney(amount);
    const group = params.newGroupId();
    const targets = remaining
      .map((value, line) => ({ value, line }))
      .filter(({ value }) => !isZeroMoney(value));
    let assigned = roundMoney("0");
    targets.forEach(({ value, line }, position) => {
      const last = position === targets.length - 1;
      const part = last
        ? subMoney(amount, assigned)
        : roundMoney(mulMoney(amount, value).div(base));
      assigned = assigned.plus(part);
      remaining[line] = subMoney(value, part);
      manual.push({
        lineIndex: line,
        label: discountLabel(discount),
        percent: percentText(discount),
        amount: toDbMoney(part),
        scope: "sale",
        discountGroup: group,
        reason: discount.reason,
        authorizedBy: discount.authorizedBy ?? params.authorizedBy,
      });
    });
  });

  if (remaining.some((value) => compareMoney(value, "0") < 0))
    throw new DiscountError("negative_total", "El descuento deja una línea en negativo.");
  return {
    manual,
    effectivePercents: effective,
    amounts,
    lineTotals: remaining.map((value) => toDbMoney(value)),
    total: toDbMoney(sumMoney(remaining)),
  };
}
