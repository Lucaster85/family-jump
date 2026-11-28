/**
 * Limpieza de datos personales antes de mandar un error al registro de errores (P18). Los errores
 * viajan a un servicio de afuera: **no pueden llevar emails, documentos, nombres ni contenidos de
 * formularios**. Se limpia por el NOMBRE del campo y por la FORMA del valor.
 */
export const SCRUBBED = "[omitido]";

const SENSITIVE_KEYS = new Set([
  "email",
  "mail",
  "name",
  "firstname",
  "lastname",
  "fullname",
  "phone",
  "telefono",
  "whatsapp",
  "dni",
  "document",
  "documento",
  "cuit",
  "cuil",
  "address",
  "direccion",
  "birthdate",
  "password",
  "pin",
  "token",
  "secret",
  "authorization",
  "cookie",
  "cookies",
  "body",
  "formdata",
  "data",
  "payload",
  "query",
  "querystring",
  "headers",
  "signature",
  "otp",
  "code",
  "username",
  "ip",
  "ipaddress",
  "nombre",
  "apellido",
  "celular",
  "correo",
  "domicilio",
  "hijo",
  "hijos",
  "fechanacimiento",
  "nacimiento",
  "participante",
  "participantes",
  "cliente",
  "invitado",
  "invitados",
  "useragent",
  "reason",
  "note",
  "notes",
  "message",
]);

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// Documentos y teléfonos: secuencias largas de dígitos (con puntos, guiones o espacios entre grupos).
const LONG_NUMBER =
  /\b\d{1,2}\.\d{3}\.\d{3}\b|\b(?!\d{4}-\d{2}-\d{2}\b)\d(?:[ .-]?\d){7,}\b|\b\d{7}\b/g;
const BEARER = /\b(?:Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi;
const ULID_TOKEN = /\b[A-Za-z0-9_-]{32,}\b/g;

function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEYS.has(key.toLowerCase().replace(/[^a-z]/g, ""));
}

/** Limpia un texto suelto (por ejemplo, el mensaje de un error). */
export function scrubText(text: string): string {
  return text
    .replace(EMAIL, SCRUBBED)
    .replace(BEARER, SCRUBBED)
    .replace(LONG_NUMBER, SCRUBBED)
    .replace(ULID_TOKEN, SCRUBBED);
}

/** Limpia un valor cualquiera, recorriendo objetos y listas. No modifica el original. */
export function scrubValue(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return scrubText(value);
  if (value === null || typeof value !== "object" || depth > 8) return value;
  if (Array.isArray(value)) return value.map((item) => scrubValue(item, depth + 1));
  const result: Record<string, unknown> = {};
  for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
    result[key] = isSensitiveKey(key) ? SCRUBBED : scrubValue(inner, depth + 1);
  }
  return result;
}

interface EventLike {
  user?: unknown;
  request?: Record<string, unknown>;
  breadcrumbs?: unknown;
  extra?: unknown;
  contexts?: unknown;
  message?: string;
  exception?: { values?: { value?: string; type?: string; stacktrace?: unknown }[] };
  [key: string]: unknown;
}

/**
 * Limpia un evento de Sentry: sin usuario, sin cuerpo, cookies ni encabezados del pedido, sin la
 * dirección con su parte de consulta, y con los textos y datos adicionales limpios. Se conserva lo
 * útil para arreglar el error: el tipo, el mensaje limpio, el rastro de pila y el ambiente.
 */
export function scrubEvent<T extends object>(event: T): T {
  const clean = { ...event } as EventLike;
  delete clean.user;
  if (clean.request) {
    const { method, url } = clean.request as { method?: string; url?: string };
    clean.request = {
      method,
      url:
        typeof url === "string"
          ? url.split("?")[0].replace(/\/[0-9A-HJKMNP-TV-Z]{26}(?=\/|$)/g, "/:id")
          : undefined,
    };
  }
  if (typeof clean.message === "string") clean.message = scrubText(clean.message);
  if (clean.exception?.values) {
    clean.exception = {
      ...clean.exception,
      values: clean.exception.values.map((entry) => ({
        ...entry,
        value: typeof entry.value === "string" ? scrubText(entry.value) : entry.value,
      })),
    };
  }
  if (clean.extra) clean.extra = scrubValue(clean.extra);
  if (clean.contexts) clean.contexts = scrubValue(clean.contexts);
  if (Array.isArray(clean.breadcrumbs)) {
    clean.breadcrumbs = (clean.breadcrumbs as Record<string, unknown>[]).map((crumb) => ({
      ...crumb,
      message: typeof crumb.message === "string" ? scrubText(crumb.message) : crumb.message,
      data: crumb.data ? scrubValue(crumb.data) : crumb.data,
    }));
  }
  return clean as T;
}
