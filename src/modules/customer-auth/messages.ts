/** Mensajes en español para los errores de la librería de ingreso. Nunca se muestra un error técnico. */
const MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "El email o la contraseña no son correctos.",
  INVALID_EMAIL: "Revisá el email: no parece válido.",
  INVALID_PASSWORD: "El email o la contraseña no son correctos.",
  EMAIL_NOT_VERIFIED: "Todavía no verificaste tu email.",
  PASSWORD_TOO_SHORT: "La contraseña tiene que tener al menos 10 caracteres.",
  PASSWORD_TOO_LONG: "La contraseña es demasiado larga.",
  USER_ALREADY_EXISTS: "Ya existe una cuenta con ese email.",
  INVALID_OTP: "El código no es correcto.",
  OTP_EXPIRED: "El código venció. Pedí uno nuevo.",
  TOO_MANY_ATTEMPTS: "Demasiados intentos. Pedí un código nuevo.",
};

const FALLBACK = "No pudimos completar la operación. Probá de nuevo en unos segundos.";

export function authErrorMessage(
  error: { code?: string; status?: number } | null | undefined,
): string {
  if (!error) return FALLBACK;
  if (error.code && MESSAGES[error.code]) return MESSAGES[error.code];
  if (error.status === 429) return "Hiciste demasiados intentos. Esperá un rato y volvé a probar.";
  return FALLBACK;
}

/** Clave donde se recuerda el email entre pantallas (no va en la dirección). */
export const PENDING_EMAIL_KEY = "fj:pending-email";

export function rememberEmail(email: string): void {
  try {
    sessionStorage.setItem(PENDING_EMAIL_KEY, email);
  } catch {
    // Sin almacenamiento disponible, la pantalla siguiente pide el email.
  }
}

export function recalledEmail(): string {
  try {
    return sessionStorage.getItem(PENDING_EMAIL_KEY) ?? "";
  } catch {
    return "";
  }
}
