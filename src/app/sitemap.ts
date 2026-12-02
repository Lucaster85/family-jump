import type { MetadataRoute } from "next";
import { publicLegalLinks } from "@/core/consents";
import { getDb } from "@/core/db/client";
import { isModuleEnabled } from "@/core/modules";
import { buildSitemapEntries } from "@/core/web";
import { loadSitemapPages } from "@/core/web/page-store";
import { loadPublicFaq } from "@/modules/web/faq";
import { absoluteUrl } from "@/modules/web/seo";

// Se arma en cada pedido con lo que está publicado: nunca al construir.
export const dynamic = "force-dynamic";

/**
 * `sitemap.xml`: el inicio y las páginas publicadas del gestor de contenidos (y las preguntas frecuentes si
 * tienen algo para mostrar). Una página sin publicar, o con el módulo de la web apagado, no figura.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const cms = await isModuleEnabled("cms");
  const db = getDb();
  const entries = buildSitemapEntries({
    pages: cms ? await loadSitemapPages(db) : [],
    hasFaq: cms ? (await loadPublicFaq(db)).length > 0 : false,
  });
  // Términos y privacidad, si están publicados (módulo de consentimientos).
  const legal = (await isModuleEnabled("consents")) ? await publicLegalLinks(db) : [];
  return [
    ...entries.map((entry) => ({
      url: absoluteUrl(entry.path),
      ...(entry.lastModified ? { lastModified: entry.lastModified } : {}),
    })),
    ...legal.map((link) => ({ url: absoluteUrl(link.href) })),
  ];
}
