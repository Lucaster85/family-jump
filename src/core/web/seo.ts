import type { Block } from "./blocks";
import { markdownToText } from "./richtext";

/**
 * SEO de la web (`docs/08`, sección 3): título y descripción de cada página para buscadores y para cuando
 * se comparte un link, y datos estructurados del negocio. Lógica pura.
 */

export const SEO_TITLE_MAX = 70;
export const SEO_DESCRIPTION_MAX = 160;

/** Corta un texto a `max` caracteres sin partir una palabra, y agrega «…» si lo cortó. */
export function truncateText(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  const base = lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut;
  return `${base.replace(/[\s,.;:–-]+$/, "")}…`;
}

export interface PageSeoInput {
  page: { title: string; isHome: boolean; seoTitle: string | null; seoDescription: string | null };
  blocks: readonly Pick<Block, "type" | "data">[];
  business: { name: string; footerNote: string };
}

/**
 * Título y descripción de una página. El título propio manda; si no hay, el de la página con el nombre del
 * negocio. La descripción propia manda; si no hay, el comienzo del primer texto de la página; y si
 * tampoco, la nota del pie del negocio.
 */
export function derivePageSeo({ page, blocks, business }: PageSeoInput): {
  title: string;
  description: string;
} {
  const own = page.seoTitle?.trim();
  const title = page.isHome
    ? own || business.name
    : `${own || page.title}${business.name ? ` | ${business.name}` : ""}`;

  let description = page.seoDescription?.trim() ?? "";
  if (!description) {
    for (const block of blocks) {
      const body = block.type === "text" || block.type === "events" ? block.data.body : null;
      if (typeof body === "string" && body.trim()) {
        description = markdownToText(body);
        break;
      }
    }
  }
  if (!description) description = business.footerNote.trim();
  return { title, description: truncateText(description, SEO_DESCRIPTION_MAX) };
}

const DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

export interface LocalBusinessInput {
  name: string;
  /** Dirección pública de la web (con `https://`). */
  url: string;
  logoUrl: string | null;
  phone: string;
  email: string;
  address: string;
  /** Horario habitual: 1 = lunes … 7 = domingo. Las horas son «HH:MM» o «HH:MM:SS». */
  hours: { weekday: number; opensAt: string; closesAt: string }[];
  sameAs: string[];
}

/** Datos estructurados `LocalBusiness` (schema.org) para el inicio. Solo incluye lo que está cargado. */
export function localBusinessJsonLd(input: LocalBusinessInput): Record<string, unknown> {
  const hhmm = (value: string) => value.slice(0, 5);
  // Los días con el mismo tramo se juntan en una sola especificación.
  const groups = new Map<string, string[]>();
  for (const range of [...input.hours].sort((a, b) => a.weekday - b.weekday)) {
    const day = DAYS[range.weekday - 1];
    if (!day) continue;
    const key = `${hhmm(range.opensAt)}-${hhmm(range.closesAt)}`;
    groups.set(key, [...(groups.get(key) ?? []), day]);
  }
  const hours = [...groups.entries()].map(([key, dayOfWeek]) => {
    const [opens, closes] = key.split("-");
    return { "@type": "OpeningHoursSpecification", dayOfWeek, opens, closes };
  });

  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: input.name,
    url: input.url,
  };
  if (input.logoUrl) data.image = input.logoUrl;
  if (input.phone) data.telephone = input.phone;
  if (input.email) data.email = input.email;
  if (input.address) data.address = { "@type": "PostalAddress", streetAddress: input.address };
  if (hours.length > 0) data.openingHoursSpecification = hours;
  if (input.sameAs.length > 0) data.sameAs = input.sameAs;
  return data;
}

/** Serializa datos estructurados para ponerlos dentro de un `<script type="application/ld+json">` sin poder cerrarlo. */
export function jsonLdScript(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export interface SitemapEntry {
  /** Ruta dentro de la web («/» es el inicio). */
  path: string;
  lastModified?: Date;
}

/**
 * Las direcciones del `sitemap.xml`: el inicio, las páginas publicadas (la página de inicio del gestor va
 * como «/», no con su dirección propia) y las preguntas frecuentes si hay algo para mostrar.
 */
export function buildSitemapEntries(input: {
  pages: readonly { slug: string; isHome: boolean; publishedAt: Date | null }[];
  hasFaq: boolean;
}): SitemapEntry[] {
  const entries = new Map<string, SitemapEntry>();
  entries.set("/", { path: "/" });
  for (const page of input.pages) {
    const path = page.isHome ? "/" : `/${page.slug}`;
    entries.set(path, { path, ...(page.publishedAt ? { lastModified: page.publishedAt } : {}) });
  }
  if (input.hasFaq) entries.set("/preguntas-frecuentes", { path: "/preguntas-frecuentes" });
  return [...entries.values()];
}

/** Direcciones que el sistema interno y las cuentas mantienen fuera de los buscadores. */
export const ROBOTS_DISALLOW = [
  "/admin",
  "/api",
  "/cuenta",
  "/vista-previa",
  "/ingresar",
  "/crear-cuenta",
  "/recuperar-clave",
  "/verificar-email",
] as const;

/**
 * Reglas de `robots.txt`. **Solo producción se indexa**: en local y en el ambiente de pruebas se pide a los
 * buscadores que no entren a nada (el ambiente de pruebas además responde con la cabecera que impide indexar).
 */
export function robotsRules(appEnv: "local" | "test" | "production"): {
  indexable: boolean;
  allow: string[];
  disallow: string[];
} {
  if (appEnv !== "production") return { indexable: false, allow: [], disallow: ["/"] };
  return { indexable: true, allow: ["/"], disallow: [...ROBOTS_DISALLOW] };
}
