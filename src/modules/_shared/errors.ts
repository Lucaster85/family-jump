/**
 * Error esperado de una acción: lo que se le muestra a la persona, en español.
 * Cualquier otro error se convierte en un mensaje genérico, sin datos internos.
 */
export class ActionError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ActionError";
  }
}

/** Resultado de toda acción del servidor. Nunca incluye un error interno ni un rastro de pila. */
export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string; fieldErrors?: Record<string, string[]> };

export const MESSAGES = {
  unauthorized: "No tenés permiso para hacer esto.",
  invalidInput: "Revisá los datos ingresados.",
  rateLimited: "Hiciste demasiados intentos. Esperá un rato y volvé a probar.",
  internal: "Ocurrió un error inesperado. Probá de nuevo.",
  idempotencyKeyMissing: "Falta la clave del formulario. Volvé a abrirlo e intentá de nuevo.",
  approvalRequired: "Hace falta el PIN de alguien con permiso para hacer esto.",
  idempotencyConflict: "Esta operación ya se usó con otra clave. Volvé a abrir el formulario.",
} as const;
