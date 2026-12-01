/**
 * Enlaces de la web pública. Todo destino que escribe una persona (botón de reserva, banners, menú)
 * pasa por acá: solo se aceptan direcciones internas, `https:`, `mailto:` y `tel:`. Nunca `javascript:`.
 */

/** Devuelve el destino ya normalizado, o `null` si no es seguro o está vacío. */
export function safeLink(raw: string | null | undefined): string | null {
  const value = (raw ?? "").trim();
  if (!value) return null;
  // Dirección interna: empieza con una sola barra ("//otro.sitio" no es interna).
  if (value.startsWith("/") && !value.startsWith("//") && !/[\s\\]/.test(value)) return value;
  if (/^(mailto|tel):[^\s]+$/i.test(value)) return value;
  try {
    const url = new URL(value);
    // Sin usuario ni contraseña en la dirección: sirve para disfrazar a dónde lleva el link.
    if (url.protocol === "https:" && url.hostname && !url.username && !url.password)
      return url.toString();
  } catch {
    return null;
  }
  return null;
}

export function isSafeLink(raw: string): boolean {
  return raw.trim() === "" || safeLink(raw) !== null;
}

/** Enlace de WhatsApp con el número como esté escrito (con o sin símbolos). Pide entre 8 y 15 dígitos. */
export function whatsappLink(raw: string | null | undefined): string | null {
  const digits = (raw ?? "").replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15) return null;
  return `https://wa.me/${digits}`;
}

/** Enlace "cómo llegar" a partir de la dirección escrita. */
export function directionsLink(address: string | null | undefined): string | null {
  const value = (address ?? "").trim();
  if (!value) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(value)}`;
}

const SOCIAL_HOSTS = {
  instagram: "https://www.instagram.com/",
  facebook: "https://www.facebook.com/",
  tiktok: "https://www.tiktok.com/@",
} as const;

export type SocialNetwork = keyof typeof SOCIAL_HOSTS;

/** Acepta la dirección completa (`https:`) o solo el usuario (`@familyjump` o `familyjump`). */
export function socialLink(network: SocialNetwork, raw: string | null | undefined): string | null {
  const value = (raw ?? "").trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return safeLink(value.replace(/^http:\/\//i, "https://"));
  const handle = value.replace(/^@/, "");
  if (!/^[A-Za-z0-9._-]{1,60}$/.test(handle)) return null;
  return `${SOCIAL_HOSTS[network]}${handle}`;
}
