import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt) as (
  password: string,
  salt: Buffer,
  keylen: number,
  options: { N: number },
) => Promise<Buffer>;
const N = 16384;
const KEY_LENGTH = 32;

/** Valores por defecto de D5: de 4 a 6 dígitos. */
export const DEFAULT_PIN_RULES = { minLength: 4, maxLength: 6 };

/**
 * Valida un PIN nuevo: solo dígitos, entre el mínimo y el máximo, y no los obvios (todos iguales
 * o en secuencia). Devuelve el mensaje en español, o `null` si está bien.
 */
export function validatePin(pin: string, rules = DEFAULT_PIN_RULES): string | null {
  if (!/^\d+$/.test(pin)) return "El PIN solo puede tener números.";
  if (pin.length < rules.minLength || pin.length > rules.maxLength) {
    return `El PIN tiene que tener entre ${rules.minLength} y ${rules.maxLength} dígitos.`;
  }
  if (/^(\d)\1+$/.test(pin)) return "El PIN no puede tener todos los dígitos iguales.";
  const digits = [...pin].map(Number);
  const steps = digits.slice(1).map((digit, index) => digit - digits[index]);
  if (steps.every((step) => step === 1) || steps.every((step) => step === -1)) {
    return "El PIN no puede ser una secuencia (1234, 4321).";
  }
  return null;
}

/** Hash del PIN con scrypt (herramienta de Node, sin librerías): `scrypt$N$sal$hash`. */
export async function hashPin(pin: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scryptAsync(pin, salt, KEY_LENGTH, { N });
  return `scrypt$${N}$${salt.toString("base64url")}$${hash.toString("base64url")}`;
}

export async function verifyPin(pin: string, stored: string | null | undefined): Promise<boolean> {
  if (!stored) return false;
  const [scheme, cost, salt, hash] = stored.split("$");
  if (scheme !== "scrypt" || !cost || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64url");
  const actual = await scryptAsync(pin, Buffer.from(salt, "base64url"), expected.length, {
    N: Number(cost),
  });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
