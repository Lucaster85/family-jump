import { subMoney, sumMoney, toDbMoney, type MoneyInput } from "../money";

/**
 * Totales de un documento (plan de la etapa 4, sección 4.4): lista, descuentos y total = suma de sus
 * líneas de primer nivel (las hijas de un combo van en cero). Puros.
 */
export interface TotalsLine {
  listTotal: MoneyInput;
  discountTotal: MoneyInput;
  total: MoneyInput;
  parent?: boolean;
}

export function documentTotals(lines: readonly TotalsLine[]): {
  listTotal: string;
  discountTotal: string;
  total: string;
} {
  const top = lines.filter((line) => !line.parent);
  return {
    listTotal: toDbMoney(sumMoney(top.map((line) => line.listTotal))),
    discountTotal: toDbMoney(sumMoney(top.map((line) => line.discountTotal))),
    total: toDbMoney(sumMoney(top.map((line) => line.total))),
  };
}

/** El importe en negativo (para la nota de crédito). */
export function negate(amount: MoneyInput): string {
  return toDbMoney(subMoney("0", amount));
}
