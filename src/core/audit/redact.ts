/** Texto con el que se reemplaza un dato sensible en el registro. */
export const REDACTED = "[omitido]";

const SENSITIVE_EXACT = new Set([
  "pin",
  "otp",
  "secret",
  "token",
  "code",
  "codes",
  "apikey",
  "authorization",
  "cookie",
  "cookies",
  "credential",
  "credentials",
  "signature",
  "backupcodes",
]);
const SENSITIVE_ENDINGS = [
  "password",
  "passwd",
  "secret",
  "token",
  "hash",
  "pin",
  "otp",
  "apikey",
  "privatekey",
  // Códigos de verificación y similares (un código de sede o postal NO se omite).
  "verificationcode",
  "confirmationcode",
  "resetcode",
  "securitycode",
  "accesscode",
  "pincode",
  "otpcode",
  "backupcodes",
];

function isSensitiveKey(key: string): boolean {
  const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, "");
  return (
    SENSITIVE_EXACT.has(normalized) ||
    SENSITIVE_ENDINGS.some((ending) => normalized.endsWith(ending))
  );
}

/**
 * Quita de `before` y `after` todo lo que no debe guardarse nunca: contraseñas, PIN, claves, tokens
 * y códigos. Recorre objetos y listas a cualquier profundidad y no modifica el original.
 */
export function redactSensitive(value: unknown, depth = 0): unknown {
  if (depth > 10 || value === null || typeof value !== "object") return value;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map((item) => redactSensitive(item, depth + 1));
  const result: Record<string, unknown> = {};
  for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
    result[key] = isSensitiveKey(key) ? REDACTED : redactSensitive(inner, depth + 1);
  }
  return result;
}
