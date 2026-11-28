import { MoneyError, parseMoney, toDbMoney } from "../core/money";

/**
 * Normaliza lo que escribe una persona en un campo de monto: acepta coma o punto decimal
 * ("1234,5" o "1234.5") y devuelve el texto con punto ("1234.5"). Devuelve `null` si no es un monto.
 * Sin separador de miles: el campo no lo admite para evitar ambigüedades.
 */
export function normalizeMoneyInput(text: string): string | null {
  const trimmed = text.trim().replace(",", ".");
  if (trimmed === "") return null;
  try {
    parseMoney(trimmed);
    return trimmed;
  } catch (error) {
    if (error instanceof MoneyError) return null;
    throw error;
  }
}

/** Texto con dos decimales para mostrar al salir del campo ("1234.5" pasa a "1234.50"). */
export function formatMoneyInput(text: string): string {
  const normalized = normalizeMoneyInput(text);
  return normalized === null ? text : toDbMoney(normalized);
}
