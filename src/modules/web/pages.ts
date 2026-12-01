import { inArray } from "drizzle-orm";
import { getDb, type DbExecutor } from "@/core/db/client";
import { mediaAssets } from "@/core/db/schema";
import { isModuleEnabled } from "@/core/modules";
import { blocksMediaIds } from "@/core/web/blocks";
import { loadPublishedHome, loadPublishedPage, type PublishedPage } from "@/core/web/page-store";
import { toMediaView } from "./media";
import type { MediaMap, PageContext } from "@/ui";
import { loadPublicFaq } from "./faq";
import { buildInquiryForm } from "./inquiry";
import { getPublicSite } from "./public-site";

export interface PageContent extends PublishedPage {
  media: MediaMap;
  /** Lo que necesitan los bloques de contacto, reserva, preguntas y consulta. */
  context: PageContext;
}

/** Los medios que usan los bloques, listos para dibujar. */
export async function resolveMedia(
  db: DbExecutor,
  blocks: PublishedPage["blocks"],
): Promise<MediaMap> {
  const ids = blocksMediaIds(blocks);
  if (ids.length === 0) return {};
  const rows = await db.select().from(mediaAssets).where(inArray(mediaAssets.id, ids));
  return Object.fromEntries(rows.map((row) => [row.id, toMediaView(row)]));
}

/**
 * Arma lo que hace falta para dibujar una página: sus medios y el contexto del negocio. Las preguntas
 * frecuentes solo se leen si la página tiene un bloque que las usa.
 */
export async function withMedia(
  db: DbExecutor,
  content: PublishedPage | null,
): Promise<PageContent | null> {
  if (!content) return null;
  const site = await getPublicSite();
  const usesFaq = content.blocks.some((block) => block.type === "faq");
  const usesInquiry = content.blocks.some((block) => block.type === "inquiry");
  return {
    ...content,
    media: await resolveMedia(db, content.blocks),
    context: {
      bookingUrl: site.bookingUrl,
      whatsappUrl: site.footer.whatsappUrl,
      contact: site.footer,
      faq: usesFaq ? await loadPublicFaq(db) : [],
      inquiryForm: usesInquiry ? await buildInquiryForm() : null,
    },
  };
}

/** La página publicada de una dirección. Con el módulo de la web apagado, no hay páginas. */
export async function getPublishedPage(
  slug: string,
  db: DbExecutor = getDb(),
): Promise<PageContent | null> {
  if (!(await isModuleEnabled("cms"))) return null;
  return withMedia(db, await loadPublishedPage(db, slug));
}

/** La página de inicio armada con el gestor de contenidos, si hay una publicada. */
export async function getPublishedHome(db: DbExecutor = getDb()): Promise<PageContent | null> {
  if (!(await isModuleEnabled("cms"))) return null;
  return withMedia(db, await loadPublishedHome(db));
}
