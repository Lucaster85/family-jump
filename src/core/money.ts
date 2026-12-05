import Decimal from "decimal.js";

/**
 * Dinero. Siempre con decimales exactos, nunca con `number` de coma flotante.
 * En la base se guarda como `DECIMAL(12,2)` y viaja como texto ("1234.50").
 *
 * Redondeo: a dos decimales, mitad hacia arriba (0,005 pasa a 0,01; -0,005 pasa a -0,01).
 */
const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export type Money = Decimal;
export type MoneyInput = Money | string;

const NUMERIC_TEXT = /^-?\d+(\.\d+)?$/;

export class MoneyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MoneyError";
  }
}

function toDecimal(input: MoneyInput): Decimal {
  if (typeof input === "string") return parseMoney(input);
  return new D(input);
}

/** Convierte el texto que guarda la base (o un texto numérico con punto) en dinero. Sin redondear. */
export function parseMoney(text: string): Money {
  if (!NUMERIC_TEXT.test(text)) {
    throw new MoneyError(`Monto inválido: "${text}"`);
  }
  return new D(text);
}

/** Redondea a dos decimales. */
export function roundMoney(input: MoneyInput): Money {
  return toDecimal(input).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

export function addMoney(a: MoneyInput, b: MoneyInput): Money {
  return roundMoney(toDecimal(a).plus(toDecimal(b)));
}

export function subMoney(a: MoneyInput, b: MoneyInput): Money {
  return roundMoney(toDecimal(a).minus(toDecimal(b)));
}

/** Multiplica un monto por una cantidad o un factor (texto numérico). */
export function mulMoney(amount: MoneyInput, factor: MoneyInput): Money {
  return roundMoney(toDecimal(amount).times(toDecimal(factor)));
}

/** Calcula un porcentaje de un monto: `percentOf("200.00", "21")` da 42,00. */
export function percentOf(amount: MoneyInput, percent: MoneyInput): Money {
  return roundMoney(toDecimal(amount).times(toDecimal(percent)).div(100));
}

/** Suma una lista de montos. Una lista vacía da 0,00. */
export function sumMoney(amounts: MoneyInput[]): Money {
  return roundMoney(
    amounts.reduce<Decimal>((total, item) => total.plus(toDecimal(item)), new D(0)),
  );
}

/** Texto para guardar en la base: siempre dos decimales ("1234.50"). */
export function toDbMoney(input: MoneyInput): string {
  return roundMoney(input).toFixed(2);
}

/** Lee lo que devuelve la base. */
export function fromDbMoney(text: string): Money {
  return parseMoney(text);
}

export function compareMoney(a: MoneyInput, b: MoneyInput): -1 | 0 | 1 {
  return toDecimal(a).comparedTo(toDecimal(b)) as -1 | 0 | 1;
}

export function isZeroMoney(input: MoneyInput): boolean {
  return toDecimal(input).isZero();
}

/**
 * Monto para mostrar, como se escribe en Argentina: punto de miles y coma decimal, sin decimales si
 * son cero. `formatMoney("3500.00")` da "$ 3.500"; `formatMoney("1234.5")`, "$ 1.234,50".
 */
export function formatMoney(input: MoneyInput): string {
  const rounded = roundMoney(input);
  const sign = rounded.isNegative() && !rounded.isZero() ? "-" : "";
  const [whole, cents] = rounded.abs().toFixed(2).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${sign}$ ${grouped}${cents === "00" ? "" : `,${cents}`}`;
}
