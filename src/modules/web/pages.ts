import { inArray } from "drizzle-orm";
import { getDb, type DbExecutor } from "@/core/db/client";
import { mediaAssets } from "@/core/db/schema";
import { isModuleEnabled } from "@/core/modules";
import { blocksMediaIds } from "@/core/web/blocks";
import { loadPublishedHome, loadPublishedPage, type PublishedPage } from "@/core/web/page-store";
import { toMediaView } from "./media";
import type { MediaMap } from "@/ui";

export interface PageContent extends PublishedPage {
  media: MediaMap;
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

async function withMedia(
  db: DbExecutor,
  content: PublishedPage | null,
): Promise<PageContent | null> {
  return content ? { ...content, media: await resolveMedia(db, content.blocks) } : null;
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

export { withMedia };
