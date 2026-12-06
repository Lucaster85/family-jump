import { compareMoney, formatMoney, isZeroMoney, subMoney, sumMoney, toDbMoney } from "../money";

/**
 * Saldo de una reserva o de una venta (plan de la etapa 4, sección 4.4). **No se guarda: se calcula.**
 * Suma de los totales de sus documentos (las notas de crédito ya vienen en negativo) menos la suma de sus
 * cobros. Pura.
 */

export type BalanceState = "to_collect" | "paid" | "to_refund" | "no_charge";

export interface Balance {
  /** Documentos menos cobros. */
  balance: string;
  state: BalanceState;
  /** "A cobrar $ 20.000", "Pagada", "A devolver $ 20.000" o "Sin cargo". */
  label: string;
  documentsTotal: string;
  paymentsTotal: string;
}

export function bookingBalance(
  documents: readonly { total: string }[],
  payments: readonly { amount: string }[],
): Balance {
  const documentsTotal = sumMoney(documents.map((d) => d.total));
  const paymentsTotal = sumMoney(payments.map((p) => p.amount));
  const balance = subMoney(documentsTotal, paymentsTotal);
  let state: BalanceState;
  if (compareMoney(balance, "0") > 0) state = "to_collect";
  else if (compareMoney(balance, "0") < 0) state = "to_refund";
  else state = payments.length > 0 && !isZeroMoney(paymentsTotal) ? "paid" : "no_charge";
  const label =
    state === "to_collect"
      ? `A cobrar ${formatMoney(balance)}`
      : state === "to_refund"
        ? `A devolver ${formatMoney(subMoney("0", balance))}`
        : state === "paid"
          ? "Pagada"
          : "Sin cargo";
  return {
    balance: toDbMoney(balance),
    state,
    label,
    documentsTotal: toDbMoney(documentsTotal),
    paymentsTotal: toDbMoney(paymentsTotal),
  };
}

/** El saldo de una venta se calcula igual: la venta, su nota de crédito (si tiene) y sus cobros. */
export const saleBalance = bookingBalance;
