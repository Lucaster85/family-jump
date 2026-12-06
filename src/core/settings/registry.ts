import { z } from "zod";
import { MODULE_KEYS, type ModuleKey } from "../modules/modules";
import { isSafeLink } from "../web/links";

export type SettingScope = "platform" | "business";

export interface SettingDefinition<S extends z.ZodType = z.ZodType> {
  scope: SettingScope;
  /** Nombre dentro del ámbito; la clave completa es `<ámbito>.<nombre>`. */
  name: string;
  schema: S;
  defaultValue: z.infer<S>;
  /** Nombre y descripción en español, para las pantallas de configuración. */
  label: string;
  description: string;
}

function define<S extends z.ZodType>(definition: SettingDefinition<S>): SettingDefinition<S> {
  // El valor por defecto tiene que cumplir su propio esquema.
  definition.schema.parse(definition.defaultValue);
  return definition;
}

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Tiene que ser un color como #1e40af");
const shortText = (max: number) => z.string().trim().max(max);

/**
 * Registro de claves de configuración. **No existen claves fuera de este registro.**
 * Plataforma: la configura el superadmin. Negocio: la edita el admin del cliente.
 */
export const SETTINGS = {
  "platform.modules": define({
    scope: "platform",
    name: "modules",
    schema: z
      .array(z.enum(MODULE_KEYS))
      .refine((list) => new Set(list).size === list.length, "Hay módulos repetidos"),
    defaultValue: [] as ModuleKey[],
    label: "Módulos prendidos",
    description: "Lista de módulos que usa esta instalación.",
  }),
  "platform.theme": define({
    scope: "platform",
    name: "theme",
    schema: z.string().regex(/^[a-z0-9-]{1,60}$/, "Nombre de tema inválido"),
    defaultValue: "default",
    label: "Tema",
    description: "Nombre del tema visual de la web pública.",
  }),
  "platform.captcha": define({
    scope: "platform",
    name: "captcha",
    schema: z.object({
      /** Clave pública de Cloudflare Turnstile. La secreta es una variable de entorno del servidor. */
      turnstileSiteKey: shortText(100),
    }),
    defaultValue: { turnstileSiteKey: "" },
    label: "Protección contra robots",
    description: "Clave pública de Cloudflare Turnstile para los formularios de la web.",
  }),
  "business.identity": define({
    scope: "business",
    name: "identity",
    schema: z.object({ name: z.string().trim().min(1, "Falta el nombre").max(100) }),
    defaultValue: { name: "Mi negocio" },
    label: "Nombre comercial",
    description: "Cómo se llama el negocio.",
  }),
  "business.brand": define({
    scope: "business",
    name: "brand",
    schema: z.object({
      logoKey: z.string().max(200).nullable(),
      primary: hexColor,
      secondary: hexColor,
    }),
    defaultValue: { logoKey: null as string | null, primary: "#1e40af", secondary: "#0f766e" },
    label: "Marca",
    description: "Logo y colores principales del negocio.",
  }),
  "business.contact": define({
    scope: "business",
    name: "contact",
    schema: z.object({
      phone: shortText(40),
      whatsapp: shortText(40),
      email: z.union([z.literal(""), z.email().max(150)]),
      address: shortText(200),
    }),
    defaultValue: { phone: "", whatsapp: "", email: "", address: "" },
    label: "Contacto",
    description: "Teléfono, WhatsApp, email y dirección del negocio.",
  }),
  "business.social": define({
    scope: "business",
    name: "social",
    schema: z.object({
      instagram: shortText(150),
      facebook: shortText(150),
      tiktok: shortText(150),
    }),
    defaultValue: { instagram: "", facebook: "", tiktok: "" },
    label: "Redes sociales",
    description: "Cuentas del negocio en redes sociales.",
  }),
  "business.web": define({
    scope: "business",
    name: "web",
    schema: z.object({
      /** A dónde lleva el botón "Reservar". Vacío: el botón no se muestra. */
      bookingUrl: shortText(300).refine(
        isSafeLink,
        "Tiene que ser una dirección del sitio (como /reservar) o una que empiece con https://",
      ),
      whatsappFloating: z.boolean(),
      footerNote: shortText(200),
    }),
    defaultValue: { bookingUrl: "", whatsappFloating: true, footerNote: "" },
    label: "Web pública",
    description: "Botón de reserva, botón flotante de WhatsApp y nota del pie de la web.",
  }),
  "business.bookings": define({
    scope: "business",
    name: "bookings",
    // Valores iniciales de la etapa 4 (sección 4.8 del plan; `18`, 2.4, 2.5, 2.6 y 2.13).
    schema: z.object({
      holdMinutes: z.number().int().min(5).max(60),
      horizonDays: z.number().int().min(14).max(365),
      receptionCurrentSlotMinutes: z.number().int().min(0).max(50),
      webCurrentSlotMinutes: z.number().int().min(0).max(50),
      webMaxPersons: z.number().int().min(1).max(100),
      customerReprogramHoursBefore: z.number().int().min(0).max(168),
      customerReprogramMax: z.number().int().min(0).max(5),
      reminderHoursBefore: z.number().int().min(2).max(72),
      defaultArrivalMinutes: z.number().int().min(0).max(60),
    }),
    defaultValue: {
      holdMinutes: 15,
      horizonDays: 90,
      receptionCurrentSlotMinutes: 20,
      webCurrentSlotMinutes: 0,
      webMaxPersons: 20,
      customerReprogramHoursBefore: 24,
      customerReprogramMax: 2,
      reminderHoursBefore: 24,
      defaultArrivalMinutes: 15,
    },
    label: "Reservas",
    description:
      "Retención de la reserva web, horizonte, franja en curso, tope de personas y avisos.",
  }),
  "business.security": define({
    scope: "business",
    name: "security",
    schema: z
      .object({
        pinMinLength: z.number().int().min(4).max(8),
        pinMaxLength: z.number().int().min(4).max(8),
        pinMaxFailedAttempts: z.number().int().min(3).max(20),
        pinLockMinutes: z.number().int().min(1).max(1440),
        stationMaxFailedAttempts: z.number().int().min(5).max(100),
        stationWindowMinutes: z.number().int().min(1).max(1440),
        stationLockMinutes: z.number().int().min(1).max(1440),
        operatorIdleMinutes: z.number().int().min(1).max(120),
        sessionHours: z.number().int().min(1).max(72),
        sessionIdleMinutes: z.number().int().min(5).max(480),
        passwordMinLength: z.number().int().min(8).max(64),
      })
      .refine(
        (value) => value.pinMinLength <= value.pinMaxLength,
        "El mínimo del PIN no puede superar al máximo",
      ),
    // Valores iniciales de seguridad (D5), todos configurables.
    defaultValue: {
      pinMinLength: 4,
      pinMaxLength: 6,
      pinMaxFailedAttempts: 5,
      pinLockMinutes: 15,
      stationMaxFailedAttempts: 15,
      stationWindowMinutes: 15,
      stationLockMinutes: 15,
      operatorIdleMinutes: 5,
      sessionHours: 12,
      sessionIdleMinutes: 30,
      passwordMinLength: 10,
    },
    label: "Seguridad",
    description: "PIN, bloqueos, sesiones y contraseñas.",
  }),
} as const;

export type SettingKey = keyof typeof SETTINGS;
export type SettingValue<K extends SettingKey> = z.infer<(typeof SETTINGS)[K]["schema"]>;

export function isSettingKey(key: string): key is SettingKey {
  return Object.hasOwn(SETTINGS, key);
}
