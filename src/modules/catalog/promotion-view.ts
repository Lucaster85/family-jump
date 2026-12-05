import {
  describePromotionWindows,
  PROMOTION_STATUS_LABELS,
  promotionLabel,
  promotionStatus,
  type PromotionRow,
} from "@/core/catalog";
import { toLocalInput } from "@/core/dates";
import type { PromotionFormValue } from "./components/promotion-form";

/** Cómo se muestra una promoción en la lista: etiqueta, estado, ventanas y canales. */
export function promotionListItem(row: PromotionRow, now: Date, timeZone: string) {
  const status = promotionStatus(
    { ...row, useDateFrom: row.dateFrom, useDateTo: row.dateTo },
    now,
    timeZone,
  );
  return {
    id: row.id,
    name: row.name,
    label: promotionLabel(row),
    status,
    statusLabel: PROMOTION_STATUS_LABELS[status],
    windows: describePromotionWindows(row, timeZone),
    channels:
      [row.channelWeb ? "Web" : null, row.channelPos ? "Local" : null]
        .filter(Boolean)
        .join(" · ") || "Sin canal",
  };
}

/** Los valores del formulario a partir de lo guardado. */
export function promotionFormValue(row: PromotionRow, timeZone: string): PromotionFormValue {
  return {
    name: row.name,
    type: row.type,
    buyQuantity: row.buyQuantity?.toString() ?? "",
    payQuantity: row.payQuantity?.toString() ?? "",
    percent: row.percent ? row.percent.replace(/\.?0+$/, "") : "",
    amount: row.amount ?? "",
    minQuantity: row.minQuantity?.toString() ?? "",
    weekdays: row.weekdays,
    timeFrom: row.timeFrom ?? "",
    timeTo: row.timeTo ?? "",
    dateFrom: row.dateFrom ?? "",
    dateTo: row.dateTo ?? "",
    holidayMode: row.holidayMode,
    saleStartsAt: row.saleStartsAt ? toLocalInput(row.saleStartsAt, timeZone) : "",
    saleEndsAt: row.saleEndsAt ? toLocalInput(row.saleEndsAt, timeZone) : "",
    channelWeb: row.channelWeb,
    channelPos: row.channelPos,
    locationId: row.locationId ?? "",
    combinable: row.combinable,
    showOnWeb: row.showOnWeb,
    publicDescription: row.publicDescription ?? "",
    imageMediaId: row.imageMediaId,
  };
}
