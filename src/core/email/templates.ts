import { z } from "zod";

export interface EmailBrand {
  name: string;
  /** Dirección pública del logo, si el negocio cargó uno. */
  logoUrl?: string | null;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** Marco común de todos los emails: nombre y logo del negocio (de la configuración). */
function frame(brand: EmailBrand, bodyHtml: string): string {
  const logo = brand.logoUrl
    ? `<img src="${escapeHtml(brand.logoUrl)}" alt="${escapeHtml(brand.name)}" height="48" style="display:block;margin:0 auto 12px">`
    : "";
  return (
    `<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#18181b">` +
    `${logo}<h2 style="text-align:center;margin:0 0 24px">${escapeHtml(brand.name)}</h2>` +
    `${bodyHtml}` +
    `<p style="margin-top:32px;font-size:12px;color:#52525b">Este mensaje se envió automáticamente. No respondas a este email.</p>` +
    `</div>`
  );
}

interface TemplateDefinition<S extends z.ZodType> {
  schema: S;
  render: (data: z.infer<S>, brand: EmailBrand) => RenderedEmail;
}

function template<S extends z.ZodType>(definition: TemplateDefinition<S>): TemplateDefinition<S> {
  return definition;
}

/** Lo que lleva un aviso de reserva (etapa 4, RS11): solo datos del propio responsable. */
const bookingNotice = z.object({
  name: z.string().max(100).optional(),
  code: z.string().min(1).max(10),
  dayText: z.string().min(1).max(60),
  time: z.string().min(1).max(10),
  products: z.array(z.string().max(200)).max(40),
  arrivalMinutes: z.number().int().positive().nullable(),
  pendingConsents: z.array(z.string().max(200)).max(80),
  consentUrl: z.url().max(500).nullable(),
  bookingUrl: z.url().max(500).nullable(),
});

const button = (url: string, label: string) =>
  `<p style="text-align:center"><a href="${escapeHtml(url)}" style="display:inline-block;padding:12px 20px;border-radius:999px;background:#18181b;color:#fff;text-decoration:none">${escapeHtml(label)}</a></p>`;

/** El cuerpo común de los avisos; la cancelación no lleva llegada, consentimientos ni productos. */
function renderBooking(
  data: z.infer<typeof bookingNotice>,
  brand: EmailBrand,
  copy: { subject: string; intro: string; cancelled?: boolean },
): RenderedEmail {
  const greeting = data.name ? `Hola ${data.name},` : "Hola,";
  const when = `${data.dayText} a las ${data.time}`;
  const arrival =
    !copy.cancelled && data.arrivalMinutes ? `Llegá ${data.arrivalMinutes} minutos antes.` : null;
  const products = copy.cancelled ? [] : data.products;
  const pending = copy.cancelled ? [] : data.pendingConsents;
  const consent = pending.length
    ? `Falta firmar el consentimiento de: ${pending.join(", ")}.`
    : null;
  return {
    subject: `${copy.subject} ${data.code} — ${brand.name}`,
    html: frame(
      brand,
      `<p>${escapeHtml(greeting)}</p><p>${escapeHtml(copy.intro)}</p>` +
        `<p style="font-size:28px;letter-spacing:4px;font-weight:bold;text-align:center">${escapeHtml(data.code)}</p>` +
        `<p style="text-align:center"><strong>${escapeHtml(when)}</strong></p>` +
        (products.length
          ? `<ul>${products.map((p) => `<li>${escapeHtml(p)}</li>`).join("")}</ul>`
          : "") +
        (arrival ? `<p>${arrival}</p>` : "") +
        (consent ? `<p>${escapeHtml(consent)}</p>` : "") +
        (consent && data.consentUrl ? button(data.consentUrl, "Firmar ahora") : "") +
        (data.bookingUrl ? button(data.bookingUrl, "Ver mi reserva") : ""),
    ),
    text: [
      greeting,
      "",
      copy.intro,
      `Código: ${data.code}`,
      `Cuándo: ${when}`,
      ...products.map((p) => `- ${p}`),
      arrival,
      consent,
      consent && data.consentUrl ? `Firmar: ${data.consentUrl}` : null,
      data.bookingUrl ? `Mi reserva: ${data.bookingUrl}` : null,
    ]
      .filter((line) => line !== null)
      .join("\n"),
  };
}

/** Plantillas de la etapa 0. Cada una devuelve asunto, HTML y texto plano sobre el marco común. */
export const EMAIL_TEMPLATES = {
  "verification-code": template({
    schema: z.object({
      code: z.string().regex(/^\d{6}$/),
      name: z.string().max(100).optional(),
      expiresMinutes: z.number().int().positive().default(10),
    }),
    render: ({ code, name, expiresMinutes }, brand) => {
      const greeting = name ? `Hola ${name},` : "Hola,";
      return {
        subject: `Tu código de verificación de ${brand.name}`,
        html: frame(
          brand,
          `<p>${escapeHtml(greeting)}</p><p>Tu código de verificación es:</p>` +
            `<p style="font-size:32px;letter-spacing:6px;font-weight:bold;text-align:center">${code}</p>` +
            `<p>Vale ${expiresMinutes} minutos. Si no lo pediste vos, ignorá este mensaje.</p>`,
        ),
        text: `${greeting}\n\nTu código de verificación de ${brand.name} es: ${code}\nVale ${expiresMinutes} minutos. Si no lo pediste vos, ignorá este mensaje.`,
      };
    },
  }),
  "password-reset": template({
    schema: z.object({
      code: z.string().regex(/^\d{6}$/),
      name: z.string().max(100).optional(),
      expiresMinutes: z.number().int().positive().default(10),
    }),
    render: ({ code, name, expiresMinutes }, brand) => {
      const greeting = name ? `Hola ${name},` : "Hola,";
      return {
        subject: `Recuperá tu contraseña de ${brand.name}`,
        html: frame(
          brand,
          `<p>${escapeHtml(greeting)}</p><p>Para elegir una contraseña nueva, ingresá este código:</p>` +
            `<p style="font-size:32px;letter-spacing:6px;font-weight:bold;text-align:center">${code}</p>` +
            `<p>Vale ${expiresMinutes} minutos. Si no lo pediste vos, ignorá este mensaje: tu contraseña no cambia.</p>`,
        ),
        text: `${greeting}\n\nPara elegir una contraseña nueva en ${brand.name}, ingresá este código: ${code}\nVale ${expiresMinutes} minutos. Si no lo pediste vos, ignorá este mensaje: tu contraseña no cambia.`,
      };
    },
  }),
  "link-code": template({
    schema: z.object({
      code: z.string().regex(/^\d{6}$/),
      expiresMinutes: z.number().int().positive().default(10),
    }),
    render: ({ code, expiresMinutes }, brand) => ({
      subject: `Tu código para traer tus datos a tu cuenta de ${brand.name}`,
      html: frame(
        brand,
        `<p>Hola,</p><p>Alguien está creando una cuenta en la web de ${escapeHtml(brand.name)} con tu documento y pidió traer tus datos y los de tu familia. Si fuiste vos, escribí este código en la web:</p>` +
          `<p style="font-size:32px;letter-spacing:6px;font-weight:bold;text-align:center">${code}</p>` +
          `<p>Vale ${expiresMinutes} minutos. <strong>Si no fuiste vos, no se lo des a nadie</strong> e ignorá este mensaje: tus datos no se comparten.</p>`,
      ),
      text: `Hola,\n\nAlguien está creando una cuenta en la web de ${brand.name} con tu documento y pidió traer tus datos y los de tu familia. Si fuiste vos, escribí este código en la web: ${code}\nVale ${expiresMinutes} minutos. Si no fuiste vos, no se lo des a nadie e ignorá este mensaje: tus datos no se comparten.`,
    }),
  }),
  "consent-copy": template({
    schema: z.object({
      name: z.string().max(100).optional(),
      documentName: z.string().min(1).max(120),
      versionNumber: z.number().int().positive(),
      signedAtText: z.string().min(1).max(40),
    }),
    render: ({ name, documentName, versionNumber, signedAtText }, brand) => {
      const greeting = name ? `Hola ${name},` : "Hola,";
      return {
        subject: `Tu copia de "${documentName}" — ${brand.name}`,
        html: frame(
          brand,
          `<p>${escapeHtml(greeting)}</p>` +
            `<p>Te mandamos una copia de <strong>${escapeHtml(documentName)}</strong> (versión ${versionNumber}) que firmaste el ${escapeHtml(signedAtText)}. Está en el PDF adjunto.</p>` +
            `<p>Guardala: es tu constancia de lo que firmaste.</p>`,
        ),
        text: `${greeting}\n\nTe mandamos una copia de "${documentName}" (versión ${versionNumber}) que firmaste el ${signedAtText}. Está en el PDF adjunto.\nGuardala: es tu constancia de lo que firmaste.`,
      };
    },
  }),
  "consent-new-version": template({
    schema: z.object({
      name: z.string().max(100).optional(),
      documentName: z.string().min(1).max(120),
      signUrl: z.url().max(500),
    }),
    render: ({ name, documentName, signUrl }, brand) => {
      const greeting = name ? `Hola ${name},` : "Hola,";
      return {
        subject: `Actualizamos "${documentName}" — ${brand.name}`,
        html: frame(
          brand,
          `<p>${escapeHtml(greeting)}</p>` +
            `<p>Actualizamos <strong>${escapeHtml(documentName)}</strong>. Para la próxima visita, hay que volver a firmarlo. Lo podés hacer desde tu celular:</p>` +
            `<p style="text-align:center"><a href="${escapeHtml(signUrl)}" style="display:inline-block;padding:12px 20px;border-radius:999px;background:#18181b;color:#fff;text-decoration:none">Firmar ahora</a></p>`,
        ),
        text: `${greeting}\n\nActualizamos "${documentName}". Para la próxima visita, hay que volver a firmarlo. Lo podés hacer desde tu celular: ${signUrl}`,
      };
    },
  }),
  "booking-confirmed": template({
    schema: bookingNotice,
    render: (data, brand) =>
      renderBooking(data, brand, {
        subject: "Tu reserva",
        intro: "Tu reserva está confirmada. Mostrá este código en recepción.",
      }),
  }),
  "booking-reminder": template({
    schema: bookingNotice,
    render: (data, brand) =>
      renderBooking(data, brand, {
        subject: "Te esperamos: reserva",
        intro: "Te recordamos tu reserva. Mostrá este código en recepción.",
      }),
  }),
  "booking-reprogrammed": template({
    schema: bookingNotice,
    render: (data, brand) =>
      renderBooking(data, brand, {
        subject: "Cambiamos tu reserva",
        intro: "Tu reserva tiene un nuevo día u hora.",
      }),
  }),
  "booking-cancelled": template({
    schema: bookingNotice,
    render: (data, brand) =>
      renderBooking(data, brand, {
        subject: "Cancelamos tu reserva",
        intro: "Tu reserva quedó cancelada.",
        cancelled: true,
      }),
  }),
  test: template({
    schema: z.object({}),
    render: (_data, brand) => ({
      subject: `Email de prueba de ${brand.name}`,
      html: frame(brand, `<p>Si estás leyendo esto, el envío de emails funciona.</p>`),
      text: `Si estás leyendo esto, el envío de emails de ${brand.name} funciona.`,
    }),
  }),
} as const;

export type EmailTemplateName = keyof typeof EMAIL_TEMPLATES;
export type EmailTemplateData<T extends EmailTemplateName> = z.input<
  (typeof EMAIL_TEMPLATES)[T]["schema"]
>;

export function isEmailTemplate(name: string): name is EmailTemplateName {
  return Object.hasOwn(EMAIL_TEMPLATES, name);
}

/** Valida los datos y arma el email. */
export function renderEmail(
  name: EmailTemplateName,
  data: unknown,
  brand: EmailBrand,
): RenderedEmail {
  const definition = EMAIL_TEMPLATES[name];
  const parsed = definition.schema.parse(data);
  return (definition.render as (data: unknown, brand: EmailBrand) => RenderedEmail)(parsed, brand);
}
