/** Canales y textos del opt-in de marketing (K17). Sin base de datos: los usan también las pantallas. */

export const MARKETING_CHANNELS = ["email", "whatsapp"] as const;
export type MarketingChannel = (typeof MARKETING_CHANNELS)[number];

export const MARKETING_SOURCES = ["signup", "portal", "reception", "import"] as const;
export type MarketingSource = (typeof MARKETING_SOURCES)[number];

export const MARKETING_SOURCE_LABELS: Record<MarketingSource, string> = {
  signup: "Al crear la cuenta",
  portal: "Desde su cuenta",
  reception: "En recepción",
  import: "Importación",
};

/** El texto exacto que se muestra (y que queda guardado como prueba). */
export function marketingText(channel: MarketingChannel, businessName: string): string {
  return channel === "email"
    ? `Quiero recibir novedades y promociones de ${businessName} por email`
    : `Quiero recibir novedades y promociones de ${businessName} por WhatsApp`;
}
