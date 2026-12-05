import Decimal from "decimal.js";
import { z } from "zod";
import { businessDate, formatDateTime } from "../dates";
import { formatMoney, toDbMoney } from "../money";
import { describeWindow, useWindowSchema, type UseWindow } from "../pricing/window";

/**
 * Promociones (plan de la etapa 3, paso CA5): validación, estado y etiqueta. Puras. El cálculo del
 * descuento es el motor de `src/core/pricing/promotions.ts` (paso CA6).
 */

export const PROMOTION_TYPES = ["n_for_m", "percent", "amount", "fixed_price"] as const;
export type PromotionType = (typeof PROMOTION_TYPES)[number];

export const PROMOTION_TYPE_LABELS: Record<PromotionType, string> = {
  n_for_m: "Lleva N, paga M",
  percent: "Porcentaje",
  amount: "Monto de descuento",
  fixed_price: "Precio especial",
};

export const PROMOTION_TYPE_HINTS: Record<PromotionType, string> = {
  n_for_m: "2x1, 3x2, 10 pagan 8: en cada grupo, la más barata va de regalo",
  percent: "Un porcentaje menos en cada unidad",
  amount: "Un monto menos en cada unidad",
  fixed_price: "Cada unidad a un precio especial",
};

export const MAX_PROMOTION_PRODUCTS = 100;

const SALE_INPUT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const PERCENT = /^\d{1,3}(\.\d{1,2})?$/;
const AMOUNT = /^\d{1,8}(\.\d{1,2})?$/;

const optionalInt = z.number().int().nullable().default(null);
const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((value) => (value ? value : null));
const saleInstant = z
  .string()
  .trim()
  .refine((value) => value === "" || SALE_INPUT.test(value), "La fecha y hora no es válida")
  .transform((value) => (value ? value : null));

const promotionDataSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Falta el nombre")
      .max(80, "El nombre tiene hasta 80 caracteres"),
    publicDescription: optionalText(200, "La descripción tiene hasta 200 caracteres").prefault(""),
    imageMediaId: z.string().length(26).nullable().default(null),
    showOnWeb: z.boolean().default(false),
    type: z.enum(PROMOTION_TYPES),
    buyQuantity: optionalInt,
    payQuantity: optionalInt,
    /** Texto ("20" o "12.5"); vacío si no corresponde. */
    percent: z.string().trim().default(""),
    /** Texto ("2000"); vacío si no corresponde. */
    amount: z.string().trim().default(""),
    minQuantity: optionalInt,
    channelWeb: z.boolean().default(true),
    channelPos: z.boolean().default(true),
    /** Hora del negocio, como la escribe el campo ("AAAA-MM-DDTHH:mm"). */
    saleStartsAt: saleInstant.prefault(""),
    saleEndsAt: saleInstant.prefault(""),
    combinable: z.boolean().default(false),
    /** Vacía: todas las sedes (R2). */
    locationId: z.string().length(26).nullable().default(null),
  })
  .superRefine((value, ctx) => {
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: "custom", path: [path], message });
    if (value.saleStartsAt && value.saleEndsAt && value.saleStartsAt >= value.saleEndsAt)
      issue("saleEndsAt", "El fin de la venta tiene que ser posterior al inicio.");
    if (value.type === "n_for_m") {
      const n = value.buyQuantity;
      const m = value.payQuantity;
      if (n === null || n < 2 || n > 50) issue("buyQuantity", "Lleva: de 2 a 50.");
      if (m === null || m < 1 || (n !== null && m >= n))
        issue("payQuantity", "Paga: al menos 1 y menos de lo que lleva (un 3x5 no existe).");
      if (value.percent || value.amount)
        issue("type", "«Lleva N, paga M» no lleva porcentaje ni monto.");
      if (value.minQuantity !== null) issue("minQuantity", "«Lleva N, paga M» no lleva mínimo.");
      return;
    }
    if (value.buyQuantity !== null || value.payQuantity !== null)
      issue("type", "Solo «Lleva N, paga M» lleva cantidades.");
    if (value.type === "percent") {
      const ok =
        PERCENT.test(value.percent) &&
        new Decimal(value.percent).gte("0.01") &&
        new Decimal(value.percent).lte(100);
      if (!ok) issue("percent", "El porcentaje va de 0,01 a 100.");
      if (value.amount) issue("amount", "Un porcentaje no lleva monto.");
    } else {
      const ok = AMOUNT.test(value.amount) && new Decimal(value.amount).gte("0.01");
      if (!ok) issue("amount", "El monto va de 0,01 a 99.999.999,99, con hasta dos decimales.");
      if (value.percent) issue("percent", "Un monto no lleva porcentaje.");
    }
    if (value.minQuantity !== null && (value.minQuantity < 2 || value.minQuantity > 500))
      issue("minQuantity", "El mínimo va de 2 a 500.");
  })
  .transform((value) => ({
    ...value,
    percent: value.type === "percent" ? new Decimal(value.percent).toFixed(2) : null,
    amount:
      value.type === "amount" || value.type === "fixed_price" ? toDbMoney(value.amount) : null,
  }));

/** Lo que se carga de una promoción: sus datos y su ventana de uso (`dateFrom`/`dateTo` son de la visita). */
export const promotionInputSchema = z.intersection(promotionDataSchema, useWindowSchema);
export type PromotionInput = z.infer<typeof promotionInputSchema>;

// ── Estado y etiqueta ───────────────────────────────────────────────────────

export type PromotionStatus = "paused" | "expired" | "scheduled" | "active";

export const PROMOTION_STATUS_LABELS: Record<PromotionStatus, string> = {
  paused: "Pausada",
  expired: "Vencida",
  scheduled: "Programada",
  active: "Activa",
};

/** El color del estado en las tarjetas. */
export const PROMOTION_STATUS_TONES: Record<
  PromotionStatus,
  "success" | "info" | "warning" | "neutral"
> = {
  active: "success",
  scheduled: "info",
  paused: "warning",
  expired: "neutral",
};

export interface PromotionTiming {
  isActive: boolean;
  saleStartsAt: Date | null;
  saleEndsAt: Date | null;
  useDateFrom: string | null;
  useDateTo: string | null;
}

/**
 * Estado que se muestra: **Pausada** (en pausa), **Vencida** (pasó el fin de la venta o la última fecha de
 * uso), **Programada** (no llegó el inicio de la venta o, sin ventana de venta, la primera fecha de uso) y
 * **Activa**.
 */
export function promotionStatus(
  promotion: PromotionTiming,
  now: Date,
  timeZone: string,
): PromotionStatus {
  if (!promotion.isActive) return "paused";
  const today = businessDate(now, timeZone);
  if (promotion.saleEndsAt && now >= promotion.saleEndsAt) return "expired";
  if (promotion.useDateTo && today > promotion.useDateTo) return "expired";
  if (promotion.saleStartsAt) {
    if (now < promotion.saleStartsAt) return "scheduled";
  } else if (promotion.useDateFrom && today < promotion.useDateFrom) return "scheduled";
  return "active";
}

export interface PromotionDiscount {
  type: PromotionType;
  buyQuantity: number | null;
  payQuantity: number | null;
  percent: string | null;
  amount: string | null;
}

/** "2x1", "3x2", "10x8"; "20 % menos"; "$ 2.000 menos"; "A $ 9.900". */
export function promotionLabel(promotion: PromotionDiscount): string {
  switch (promotion.type) {
    case "n_for_m":
      return `${promotion.buyQuantity}x${promotion.payQuantity}`;
    case "percent":
      return `${new Decimal(promotion.percent ?? "0").toString().replace(".", ",")} % menos`;
    case "amount":
      return `${formatMoney(promotion.amount ?? "0")} menos`;
    default:
      return `A ${formatMoney(promotion.amount ?? "0")}`;
  }
}

const dayMonth = (instant: Date, timeZone: string) => formatDateTime(instant, timeZone).slice(0, 5);

/** La ventana de venta en palabras: "A la venta del 01/12 al 31/12", "desde el 01/12", "hasta el 31/12". */
export function describeSaleWindow(
  promotion: Pick<PromotionTiming, "saleStartsAt" | "saleEndsAt">,
  timeZone: string,
): string | null {
  const { saleStartsAt: from, saleEndsAt: to } = promotion;
  if (from && to) return `A la venta del ${dayMonth(from, timeZone)} al ${dayMonth(to, timeZone)}`;
  if (from) return `A la venta desde el ${dayMonth(from, timeZone)}`;
  if (to) return `A la venta hasta el ${dayMonth(to, timeZone)}`;
  return null;
}

/** Las dos ventanas en una línea, para la tarjeta: "Vale lunes a viernes · de 10 a 15 · A la venta hasta el 31/12". */
export function describePromotionWindows(
  promotion: UseWindow & Pick<PromotionTiming, "saleStartsAt" | "saleEndsAt">,
  timeZone: string,
): string {
  const use = describeWindow(promotion);
  return [
    `Vale ${use.charAt(0).toLowerCase()}${use.slice(1)}`,
    describeSaleWindow(promotion, timeZone),
  ]
    .filter(Boolean)
    .join(" · ");
}
