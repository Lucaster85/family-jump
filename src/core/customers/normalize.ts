/**
 * Normalización para buscar y detectar duplicados (K3, plan de la etapa 2, sección 4.1). Cada ficha
 * guarda el dato como se escribió y, aparte, su copia normalizada.
 */

export const DOCUMENT_TYPES = ["dni", "passport", "other"] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  dni: "DNI",
  passport: "Pasaporte",
  other: "Otro",
};

const DOCUMENT_PATTERNS: Record<DocumentType, RegExp> = {
  dni: /^\d{7,8}$/,
  passport: /^[A-Z0-9]{6,12}$/,
  other: /^[A-Z0-9]{4,20}$/,
};

export const DOCUMENT_HINTS: Record<DocumentType, string> = {
  dni: "El DNI tiene 7 u 8 números.",
  passport: "El pasaporte tiene de 6 a 12 letras o números.",
  other: "El documento tiene de 4 a 20 letras o números.",
};

/** Documento sin puntos, espacios ni guiones, en mayúsculas: `30.123.456` → `30123456`. */
export function normalizeDocument(value: string): string {
  return value.replace(/[.\s-]/g, "").toUpperCase();
}

/** ¿El documento (ya normalizado) es válido para su tipo? */
export function isValidDocument(type: DocumentType, normalized: string): boolean {
  return DOCUMENT_PATTERNS[type].test(normalized);
}

/** Email sin espacios en los extremos y en minúsculas. No toca los puntos de Gmail. */
export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export interface NormalizedPhone {
  /** Lo que quedó después de aplicar las reglas (hasta 20 dígitos). */
  value: string;
  /** Diez dígitos: un número argentino completo. Solo los válidos cuentan para duplicados. */
  valid: boolean;
}

/**
 * Teléfono argentino a 10 dígitos: solo números; se sacan, en este orden, `00`, `54`, `9` y `0` del
 * principio; si quedan 12 dígitos, se saca el primer `15` en las posiciones 3 a 5 (después de la
 * característica). `+54 9 11 2345-6789` → `1123456789`; `011 15 2345 6789` → `1123456789`.
 */
export function normalizePhone(raw: string): NormalizedPhone {
  let digits = raw.replace(/\D/g, "");
  for (const prefix of ["00", "54", "9", "0"]) {
    if (digits.startsWith(prefix)) digits = digits.slice(prefix.length);
  }
  if (digits.length === 12) {
    for (const at of [2, 3, 4]) {
      if (digits.slice(at, at + 2) === "15") {
        digits = digits.slice(0, at) + digits.slice(at + 2);
        break;
      }
    }
  }
  digits = digits.slice(0, 20);
  return { value: digits, valid: digits.length === 10 };
}

/** Cuántos dígitos tiene lo escrito (para validar un teléfono: al menos 8). */
export function digitCount(raw: string): number {
  return raw.replace(/\D/g, "").length;
}

export type SearchKind =
  | { kind: "email"; email: string }
  | { kind: "number"; digits: string; raw: string }
  | { kind: "name"; words: string[] }
  | { kind: "empty" };

/**
 * Qué camino toma la búsqueda de clientes (sección 4.1): un email si tiene `@`; un número (documento
 * o teléfono) si son solo dígitos (con puntos, espacios, guiones, `+` o paréntesis) y al menos 7; si
 * no, hasta cuatro palabras que tienen que ser el comienzo de un nombre o un apellido.
 */
export function classifySearch(query: string): SearchKind {
  const text = query.trim();
  if (!text) return { kind: "empty" };
  if (text.includes("@")) return { kind: "email", email: normalizeEmail(text) };
  if (/^[\d\s.\-+()]+$/.test(text)) {
    const digits = text.replace(/\D/g, "");
    if (digits.length >= 7) return { kind: "number", digits, raw: text };
  }
  const words = text
    .split(/\s+/)
    .map((word) => word.replace(/[%_\\]/g, ""))
    .filter(Boolean)
    .slice(0, 4);
  return words.length ? { kind: "name", words } : { kind: "empty" };
}
