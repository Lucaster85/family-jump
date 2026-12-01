import type { ModuleKey } from "@/core/modules/modules";
import type { SystemFaq, SystemFaqSection } from "@/core/web/faq";

/**
 * Preguntas frecuentes **nuestras** (`docs/17`, sección 3): explican cómo funciona el sistema, viven
 * en el código y se actualizan solas con cada versión. El local no edita su texto: puede ocultarlas y
 * ordenarlas. Lo que dependa de la configuración va con marcadores `{{valor}}` (ver `FAQ_TOKENS`),
 * así nunca dicen algo distinto de lo que hace el sistema.
 *
 * Cada paso de ejecución que cambia algo que hace el cliente agrega acá su pregunta.
 */

/** Los marcadores que se pueden usar en las respuestas y de dónde sale cada valor. */
export const FAQ_TOKENS = {
  businessName: "Nombre comercial del negocio",
  passwordMinLength: "Largo mínimo de la contraseña (configuración de seguridad)",
  otpMinutes: "Minutos que vale el código de verificación del email",
} as const;

export type FaqToken = keyof typeof FAQ_TOKENS;

export interface SystemFaqDefinition extends SystemFaq {
  /** Módulo que tiene que estar prendido para que la pregunta se muestre. */
  module?: ModuleKey;
  /** Solo si hay ingreso con email y contraseña (sin servicio de email, en producción solo hay Google). */
  requiresEmailAuth?: boolean;
}

export const SYSTEM_FAQ_SECTIONS: readonly SystemFaqSection[] = [
  { key: "account", name: "Cuenta" },
];

export const SYSTEM_FAQ: readonly SystemFaqDefinition[] = [
  {
    key: "account.google",
    section: "account",
    question: "¿Cómo entro con Google?",
    answer:
      "Tocá **Continuar con Google** y elegí tu cuenta. Si ya tenías una cuenta en {{businessName}} con ese mismo email, es la misma cuenta: no se crea otra.",
  },
  {
    key: "account.create",
    section: "account",
    question: "¿Cómo creo un usuario con mi email?",
    requiresEmailAuth: true,
    answer:
      "Tocá **Crear cuenta** y completá tu nombre, tu email y una contraseña de al menos {{passwordMinLength}} caracteres. Te llega un **código de 6 dígitos** al email, que vale {{otpMinutes}} minutos: escribilo para verificar la cuenta. Hasta que la verifiques, la cuenta no puede usarse.",
  },
];
