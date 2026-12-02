/**
 * CUIT: 11 dígitos con dígito verificador (módulo 11). Se guarda solo con los dígitos.
 * Válido para las pruebas: `20-12345678-6`; inválido: `20-12345678-0`.
 */
const WEIGHTS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

/** Saca guiones, puntos y espacios. */
export function normalizeCuit(value: string): string {
  return value.replace(/[\s.-]/g, "");
}

export function isValidCuit(value: string): boolean {
  const digits = normalizeCuit(value);
  if (!/^\d{11}$/.test(digits)) return false;
  const sum = WEIGHTS.reduce((total, weight, index) => total + weight * Number(digits[index]), 0);
  const rest = 11 - (sum % 11);
  const check = rest === 11 ? 0 : rest === 10 ? 9 : rest;
  return check === Number(digits[10]);
}

/** `20123456786` → `20-12345678-6`. */
export function formatCuit(digits: string): string {
  return digits.length === 11
    ? `${digits.slice(0, 2)}-${digits.slice(2, 10)}-${digits.slice(10)}`
    : digits;
}
