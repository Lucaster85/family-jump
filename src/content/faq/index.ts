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
  consentValidity:
    "Cada cuánto se vuelve a firmar el deslinde para saltar: 'una vez por año', 'cada N días' o 'solo cuando cambia el texto'",
  holdMinutes: "Minutos para pagar una reserva web (configuración de reservas)",
  arrivalMinutes: "Minutos de llegada anticipada que propone un salto (configuración de reservas)",
  reprogramHours:
    "Hasta cuántas horas antes el cliente cambia el día u hora (configuración de reservas)",
  webMaxPersons: "Personas por reserva web (configuración de reservas)",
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
  { key: "consent", name: "Consentimiento" },
  { key: "prices", name: "Precios y promociones" },
  { key: "booking", name: "Reservar" },
  { key: "visit", name: "El día de la visita" },
  { key: "changes", name: "Cambios" },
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
  {
    key: "account.data",
    section: "account",
    question: "¿Qué datos me piden y para qué?",
    answer:
      "La primera vez que entrás te pedimos tu **nombre**, tu **documento** y tu **teléfono**: con eso, en recepción te encuentran en segundos y no te vuelven a pedir nada. La **fecha de nacimiento** es opcional, salvo que vos también saltes. Tu email es el de tu cuenta. Podés cambiar tus datos cuando quieras desde **Mi cuenta → Mis datos**.",
  },
  {
    key: "account.children",
    section: "account",
    question: "¿Cómo agrego a mis hijos?",
    answer:
      "Entrá a **Mi cuenta → Mi familia** y tocá **Agregar un chico**. Completá su nombre, su apellido y su **fecha de nacimiento** (la usamos para saber su edad el día de la visita). Si tiene alguna alergia o un cuidado especial, anotalo en **Algo que tengamos que saber**. Los cargás una sola vez: quedan para todas las visitas.",
  },
  {
    key: "account.returning",
    section: "account",
    question: "Ya era cliente: ¿cómo recupero mis datos y los de mis hijos?",
    answer:
      "Creá tu cuenta y completá tus datos con tu documento. Si ya tenías datos con nosotros, te mandamos un **código al email que figura en ellos**: escribilo en **¿Ya eras cliente?** y traés tus datos y los de tus chicos. Si ese email ya no lo usás, en tu próxima visita pedí en recepción que vinculen tu cuenta **mostrando tu documento**. Por seguridad, nunca mostramos datos solo con un número de documento.",
  },
  {
    key: "account.marketing",
    section: "account",
    question: "¿Cómo dejo de recibir promociones?",
    answer:
      "Entrá a **Mi cuenta → Comunicaciones** y apagá el email o el WhatsApp. Solo te escribimos si lo aceptaste, y podés cambiarlo cuando quieras. También lo podés pedir en recepción.",
  },
  {
    key: "consent.what",
    section: "consent",
    module: "consents",
    question: "¿Qué es el consentimiento y quién lo firma?",
    answer:
      "Es el **deslinde de responsabilidad** que hay que firmar antes de saltar. Lo firma un **adulto responsable** por los chicos que vienen con él (y por sí mismo, si también salta). Una firma puede cubrir a varios chicos de la familia.",
  },
  {
    key: "consent.how",
    section: "consent",
    module: "consents",
    question: "¿Cómo lo firmo desde el celular?",
    answer:
      "Entrá a **Mi cuenta** y tocá **Firmar** (o andá a **Mi cuenta → Consentimientos**). Elegí por quién firmás, leé el texto, marcá **Leí y acepto** y firmá con el dedo en el recuadro. Si no tenés cuenta, también se firma en la tablet de recepción el día de la visita.",
  },
  {
    key: "consent.renew",
    section: "consent",
    module: "consents",
    question: "¿Cada cuánto hay que volver a firmarlo?",
    answer:
      "El consentimiento se vuelve a firmar {{consentValidity}}. Además, si {{businessName}} cambia el texto de forma importante, te lo vamos a pedir de nuevo: lo vas a ver al entrar a tu cuenta.",
  },
  {
    key: "consent.copy",
    section: "consent",
    module: "consents",
    question: "¿Dónde veo lo que firmé?",
    answer:
      "En **Mi cuenta → Consentimientos** está todo lo que firmaste, con la versión del texto y a quiénes cubre. Desde ahí podés **descargar el PDF**, que tiene el texto completo y tu firma.",
  },
  {
    key: "prices.vat",
    section: "prices",
    question: "¿Los precios incluyen IVA?",
    answer: "Sí. Todos los precios que ves en la web son finales, con IVA incluido.",
  },
  {
    key: "prices.promotions",
    section: "prices",
    question: "¿Cómo se aplican las promociones?",
    answer:
      "Se aplican solas cuando comprás para un día y un horario en que valen; no hace falta ningún código. Lo que cuenta es el día y la hora de la visita, no cuándo comprás. Antes de pagar ves el descuento.",
  },
  // Etapa 4 (RS8): sección Reservar (módulo de reservas).
  {
    key: "booking.how",
    section: "booking",
    module: "bookings",
    question: "¿Cómo reservo?",
    answer:
      "Tocá **Reservar**, elegí qué y cuántos, el **día** (los días con lugar están en color) y la **hora**: cada hora muestra su total, porque el precio cambia según el día y el horario. Podés sumar medias. Para reservar tenés que **entrar con tu cuenta**; después decís quiénes saltan (es opcional) y tocás **Reservar y pagar**.",
  },
  {
    key: "booking.pay_time",
    section: "booking",
    module: "bookings",
    question: "¿Cuánto tiempo tengo para pagar?",
    answer:
      "Cuando tocás **Reservar y pagar**, el lugar queda guardado **{{holdMinutes}} minutos** mientras pagás. Si en ese tiempo no se paga, el lugar se libera y podés volver a reservar.",
  },
  {
    key: "booking.socks",
    section: "booking",
    module: "bookings",
    question: "¿Cómo sumo medias?",
    answer:
      "En el paso **¿Sumás medias?** elegís cuántos pares querés. El **talle** lo elegís al llegar, en recepción.",
  },
  {
    key: "booking.who",
    section: "booking",
    module: "bookings",
    question: "¿Tengo que decir quién salta?",
    answer:
      "No hace falta: podés elegir a los chicos de tu familia al reservar o decirlo en recepción. Lo que sí hace falta es que cada chico tenga el **consentimiento** firmado antes de saltar.",
  },
  {
    key: "booking.many",
    section: "booking",
    module: "bookings",
    question: "¿Puedo reservar para muchos chicos?",
    answer:
      "Por la web se reservan hasta **{{webMaxPersons}} personas** por reserva. Para un grupo más grande, escribinos por WhatsApp o acercate al local.",
  },
  // Etapa 4 (RS9): sección El día de la visita.
  {
    key: "visit.arrival",
    section: "visit",
    module: "bookings",
    question: "¿Cuánto antes tengo que llegar?",
    answer:
      "Llegá **{{arrivalMinutes}} minutos antes** de tu horario (lo ves en tu reserva). El salto empieza en punto aunque llegues tarde, así que conviene estar antes para el ingreso.",
  },
  {
    key: "visit.show",
    section: "visit",
    module: "bookings",
    question: "¿Qué muestro en recepción?",
    answer:
      "El **código** o el **QR** de tu reserva: están en **Mi cuenta → Mis reservas**. Si a algún chico le falta firmar el consentimiento, firmalo antes desde el celular y llegás más rápido.",
  },
  {
    key: "visit.socks",
    section: "visit",
    module: "bookings",
    question: "¿Cómo retiro las medias que pagué?",
    answer: "En recepción, cuando llegás: ahí elegís el **talle** y te las entregan.",
  },
  // Etapa 4 (RS10): sección Cambios.
  {
    key: "changes.reprogram",
    section: "changes",
    module: "bookings",
    question: "¿Cómo cambio el día o la hora?",
    answer:
      "Entrá a **Mi cuenta → Mis reservas**, abrí la reserva y tocá **Cambiar día u hora**. Se puede hasta {{reprogramHours}} horas antes, con la reserva paga y a un horario que no cueste más (no se devuelve la diferencia si cuesta menos). Para un horario más caro o con menos anticipación, escribinos.",
  },
  {
    key: "changes.cancel",
    section: "changes",
    module: "bookings",
    question: "¿Puedo cancelar?",
    answer:
      "La cancelación la hace el local: escribinos desde la reserva, en **Mi cuenta → Mis reservas**. Si ya la habías pagado, te decimos cómo se devuelve. Si solo no podés ese día, podés cambiarlo vos hasta {{reprogramHours}} horas antes.",
  },
];
