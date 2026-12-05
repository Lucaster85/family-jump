import { eq, inArray } from "drizzle-orm";
import { getDb, type DbExecutor } from "@/core/db/client";
import { mediaAssets } from "@/core/db/schema";
import { isModuleEnabled } from "@/core/modules";
import { blocksMediaIds } from "@/core/web/blocks";
import { cachedContent } from "@/core/web/content-cache";
import { slugSchema } from "@/core/web/pages";
import { loadPublishedHome, loadPublishedPage, type PublishedPage } from "@/core/web/page-store";
import { toMediaView } from "./media";
import type { MediaItemView } from "@/core/web";
import type { MediaMap, PageContext } from "@/ui";
import { loadCatalogBlocks } from "./catalog-blocks";
import { loadPublicFaq } from "./faq";
import { buildInquiryForm } from "./inquiry";
import { getPublicSite } from "./public-site";

export interface PageContent extends PublishedPage {
  media: MediaMap;
  seoImage: MediaItemView | null;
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

/** La imagen para compartir de una página (si existe y es una foto). */
async function resolveSeoImage(db: DbExecutor, id: string | null): Promise<MediaItemView | null> {
  if (!id) return null;
  const [row] = await db.select().from(mediaAssets).where(eq(mediaAssets.id, id));
  return row && row.kind === "image" ? toMediaView(row) : null;
}

/** Lo que no cambia entre visitas: la página publicada y sus medios. Es lo que se guarda en la caché. */
interface LoadedPage {
  content: PublishedPage;
  media: MediaMap;
  /** La imagen para compartir de la página, si la tiene. */
  seoImage: MediaItemView | null;
}

/**
 * Arma lo que hace falta para dibujar una página: sus medios y el contexto del negocio. Las preguntas
 * frecuentes solo se leen si la página tiene un bloque que las usa.
 */
async function assemble(
  loaded: LoadedPage,
  options: {
    faq: () => ReturnType<typeof loadPublicFaq>;
    catalog: () => ReturnType<typeof loadCatalogBlocks>;
  },
): Promise<PageContent> {
  const site = await getPublicSite();
  const { content, media, seoImage } = loaded;
  const usesFaq = content.blocks.some((block) => block.type === "faq");
  const usesInquiry = content.blocks.some((block) => block.type === "inquiry");
  return {
    ...content,
    media,
    seoImage,
    context: {
      bookingUrl: site.bookingUrl,
      whatsappUrl: site.footer.whatsappUrl,
      contact: site.footer,
      faq: usesFaq ? await options.faq() : [],
      inquiryForm: usesInquiry ? await buildInquiryForm() : null,
      // Precios y promociones del catálogo real (etapa 3, CA7): nunca un precio distinto al que se cobra.
      catalog: await options.catalog(),
    },
  };
}

/** Para la vista previa del administrador: sin caché, con lo que hay ahora en la base. */
export async function withMedia(
  db: DbExecutor,
  content: PublishedPage | null,
): Promise<PageContent | null> {
  if (!content) return null;
  return assemble(
    {
      content,
      media: await resolveMedia(db, content.blocks),
      seoImage: await resolveSeoImage(db, content.page.seoImageId),
    },
    {
      faq: () => loadPublicFaq(db),
      catalog: () => loadCatalogBlocks(db, content.blocks, { cache: false }),
    },
  );
}

const publicFaq = (db: DbExecutor) => () =>
  cachedContent("faq", async () => ({ value: await loadPublicFaq(db) }));

async function loadCached(
  db: DbExecutor,
  key: string,
  read: () => Promise<PublishedPage | null>,
): Promise<PageContent | null> {
  const loaded = await cachedContent<LoadedPage | null>(key, async () => {
    const content = await read();
    return {
      value: content
        ? {
            content,
            media: await resolveMedia(db, content.blocks),
            seoImage: await resolveSeoImage(db, content.page.seoImageId),
          }
        : null,
    };
  });
  return loaded
    ? assemble(loaded, {
        faq: publicFaq(db),
        catalog: () => loadCatalogBlocks(db, loaded.content.blocks),
      })
    : null;
}

/** La página publicada de una dirección. Con el módulo de la web apagado, no hay páginas. */
export async function getPublishedPage(
  slug: string,
  db: DbExecutor = getDb(),
): Promise<PageContent | null> {
  // Una dirección que no puede ser de una página (mayúsculas, puntos, barras, algo larguísimo) ni se busca ni se guarda
  // en la caché: así nadie llena la memoria pidiendo direcciones inventadas.
  if (!slugSchema.safeParse(slug).success) return null;
  if (!(await isModuleEnabled("cms"))) return null;
  return loadCached(db, `page:${slug}`, () => loadPublishedPage(db, slug));
}

/** La página de inicio armada con el gestor de contenidos, si hay una publicada. */
export async function getPublishedHome(db: DbExecutor = getDb()): Promise<PageContent | null> {
  if (!(await isModuleEnabled("cms"))) return null;
  return loadCached(db, "home", () => loadPublishedHome(db));
}
