import { and, asc, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import type { DbExecutor } from "../db/client";
import {
  mediaAssets,
  pages,
  pageVersions,
  staffMembers,
  users,
  type StoredBlock,
} from "../db/schema";
import { newId } from "../ids";
import {
  blocksMediaIds,
  dropMissingMedia,
  isBlockType,
  migrateBlock,
  renderableBlocks,
  type Block,
} from "./blocks";
import { pageState, type PageState } from "./pages";

/** Lectura y escritura de las páginas, sus borradores y sus versiones publicadas. */

export type PageRow = typeof pages.$inferSelect;

const toStored = (blocks: readonly Block[]): StoredBlock[] =>
  blocks.map((block) => ({
    id: block.id,
    type: block.type,
    schemaVersion: block.schemaVersion,
    visible: block.visible,
    data: block.data,
  }));

export async function getPage(db: DbExecutor, id: string): Promise<PageRow | null> {
  const [row] = await db.select().from(pages).where(eq(pages.id, id));
  return row ?? null;
}

async function getVersion(db: DbExecutor, id: string | null) {
  if (!id) return null;
  const [row] = await db.select().from(pageVersions).where(eq(pageVersions.id, id));
  return row ?? null;
}

export interface PageSummary {
  id: string;
  slug: string;
  title: string;
  isHome: boolean;
  state: PageState;
  updatedAt: Date;
}

export async function listPages(db: DbExecutor): Promise<PageSummary[]> {
  const rows = await db.select().from(pages).orderBy(desc(pages.isHome), asc(pages.title));
  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    title: row.title,
    isHome: row.isHome,
    state: pageState({ status: row.status, hasDraft: row.draftVersionId !== null }),
    updatedAt: row.updatedAt,
  }));
}

export interface EditorState {
  page: PageRow;
  /** Lo que se edita: el borrador si hay, y si no, lo publicado. */
  blocks: StoredBlock[];
  hasDraft: boolean;
  state: PageState;
}

export async function getEditorState(db: DbExecutor, id: string): Promise<EditorState | null> {
  const page = await getPage(db, id);
  if (!page) return null;
  const draft = await getVersion(db, page.draftVersionId);
  const published = draft ? null : await getVersion(db, page.publishedVersionId);
  return {
    page,
    blocks: (draft ?? published)?.blocks ?? [],
    hasDraft: draft !== null,
    state: pageState({ status: page.status, hasDraft: draft !== null }),
  };
}

/**
 * Guarda los bloques como borrador: actualiza el borrador existente o crea uno nuevo. **Nunca toca una
 * versión publicada.** Devuelve el identificador del borrador.
 */
export async function saveDraft(
  db: DbExecutor,
  pageId: string,
  blocks: readonly Block[],
  note?: string | null,
): Promise<string> {
  const page = await getPage(db, pageId);
  if (!page) throw new Error("La página no existe");
  const stored = toStored(blocks);
  if (page.draftVersionId) {
    await db
      .update(pageVersions)
      // Sin nota nueva se conserva la que ya tenía el borrador (por ejemplo, la de una restauración).
      .set(note === undefined ? { blocks: stored } : { blocks: stored, note })
      .where(
        and(eq(pageVersions.id, page.draftVersionId), sql`${pageVersions.publishedAt} IS NULL`),
      );
    return page.draftVersionId;
  }
  const id = newId();
  await db.insert(pageVersions).values({ id, pageId, blocks: stored, note: note ?? null });
  await db.update(pages).set({ draftVersionId: id }).where(eq(pages.id, pageId));
  return id;
}

/** Publica los bloques: el borrador pasa a ser la versión publicada y deja de haber borrador. */
export async function publishBlocks(
  db: DbExecutor,
  pageId: string,
  blocks: readonly Block[],
  note?: string | null,
): Promise<string> {
  const versionId = await saveDraft(db, pageId, blocks, note);
  await db
    .update(pageVersions)
    .set({ publishedAt: new Date() })
    .where(eq(pageVersions.id, versionId));
  await db
    .update(pages)
    .set({ status: "published", publishedVersionId: versionId, draftVersionId: null })
    .where(eq(pages.id, pageId));
  return versionId;
}

/** Saca la página de la web. Las versiones quedan en el historial. */
export async function unpublishPage(db: DbExecutor, pageId: string): Promise<void> {
  await db
    .update(pages)
    .set({ status: "draft", publishedVersionId: null })
    .where(eq(pages.id, pageId));
}

export interface PublishedPage {
  page: PageRow;
  blocks: Block[];
}

async function publishedFrom(
  db: DbExecutor,
  page: PageRow | undefined,
): Promise<PublishedPage | null> {
  if (!page || page.status !== "published") return null;
  const version = await getVersion(db, page.publishedVersionId);
  if (!version) return null;
  return { page, blocks: renderableBlocks(version.blocks) };
}

/** La página publicada de una dirección, lista para dibujar. `null` si no existe o no está publicada. */
export async function loadPublishedPage(
  db: DbExecutor,
  slug: string,
): Promise<PublishedPage | null> {
  const [page] = await db.select().from(pages).where(eq(pages.slug, slug));
  return publishedFrom(db, page);
}

/** La página de inicio publicada, si hay una. */
export async function loadPublishedHome(db: DbExecutor): Promise<PublishedPage | null> {
  const [page] = await db
    .select()
    .from(pages)
    .where(and(eq(pages.isHome, true), eq(pages.status, "published")));
  return publishedFrom(db, page);
}

/**
 * El borrador (o lo publicado) listo para la vista previa. Con `versionId` muestra esa versión del
 * historial (tiene que ser de esta página).
 */
export async function loadPreview(
  db: DbExecutor,
  pageId: string,
  versionId?: string,
): Promise<PublishedPage | null> {
  if (versionId) {
    const page = await getPage(db, pageId);
    const version = await getVersion(db, versionId);
    if (!page || !version || version.pageId !== pageId) return null;
    return { page, blocks: renderableBlocks(version.blocks) };
  }
  const state = await getEditorState(db, pageId);
  if (!state) return null;
  return { page: state.page, blocks: renderableBlocks(state.blocks) };
}

export interface VersionSummary {
  id: string;
  publishedAt: Date;
  note: string | null;
  /** Nombre de quien la publicó (o `null` si no se sabe). */
  author: string | null;
  /** Es la que se ve hoy en la web. */
  current: boolean;
  blockCount: number;
}

/**
 * El historial de una página: sus versiones publicadas, la más nueva primero (hasta 50). Una versión
 * publicada nunca se edita ni se borra.
 */
export async function listVersions(db: DbExecutor, pageId: string): Promise<VersionSummary[]> {
  const page = await getPage(db, pageId);
  if (!page) return [];
  const rows = await db
    .select()
    .from(pageVersions)
    .where(and(eq(pageVersions.pageId, pageId), isNotNull(pageVersions.publishedAt)))
    .orderBy(desc(pageVersions.publishedAt), desc(pageVersions.id))
    .limit(50);

  // Quién la publicó: una persona del personal o, si no, una cuenta (el superadmin).
  const actorIds = [...new Set(rows.flatMap((row) => (row.updatedBy ? [row.updatedBy] : [])))];
  const names = new Map<string, string>();
  if (actorIds.length > 0) {
    for (const person of await db
      .select({
        id: staffMembers.id,
        firstName: staffMembers.firstName,
        lastName: staffMembers.lastName,
      })
      .from(staffMembers)
      .where(inArray(staffMembers.id, actorIds)))
      names.set(person.id, `${person.firstName} ${person.lastName}`.trim());
    for (const account of await db
      .select({ id: users.id, name: users.name })
      .from(users)
      .where(inArray(users.id, actorIds)))
      if (!names.has(account.id)) names.set(account.id, account.name);
  }

  return rows.map((row) => ({
    id: row.id,
    publishedAt: row.publishedAt as Date,
    note: row.note,
    author: row.updatedBy ? (names.get(row.updatedBy) ?? null) : null,
    current: row.id === page.publishedVersionId,
    blockCount: row.blocks.length,
  }));
}

export interface RestoreResult {
  blocks: Block[];
  /** Bloques que ya no se pueden abrir (su tipo no existe más). */
  skippedBlocks: number;
  /** Referencias a fotos o videos que ya no están en la biblioteca y se sacaron. */
  removedMedia: number;
}

/**
 * Restaura una versión publicada: **crea (o reemplaza) el borrador** con una copia de sus bloques,
 * llevados al esquema actual y sin referencias a medios que ya no existen. No toca la versión elegida
 * ni lo que se ve en la web: hay que publicar. Devuelve `null` si la versión no es publicada o no es de
 * esta página.
 */
export async function restoreVersion(
  db: DbExecutor,
  pageId: string,
  versionId: string,
): Promise<RestoreResult | null> {
  const version = await getVersion(db, versionId);
  if (!version || version.pageId !== pageId || version.publishedAt === null) return null;

  let skippedBlocks = 0;
  const migrated: Block[] = [];
  for (const stored of version.blocks) {
    const result = migrateBlock(stored);
    if (!result || !isBlockType(stored.type)) {
      skippedBlocks++;
      continue;
    }
    migrated.push({ ...stored, type: stored.type, ...result });
  }

  const ids = blocksMediaIds(migrated);
  const existing = new Set<string>();
  if (ids.length > 0)
    for (const row of await db
      .select({ id: mediaAssets.id })
      .from(mediaAssets)
      .where(inArray(mediaAssets.id, ids)))
      existing.add(row.id);
  const { blocks, removed } = dropMissingMedia(migrated, existing);

  const when = new Intl.DateTimeFormat("es-AR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Argentina/Buenos_Aires",
  }).format(version.publishedAt);
  await saveDraft(db, pageId, blocks, `Restaurada de la versión del ${when}`);
  return { blocks, skippedBlocks, removedMedia: removed };
}

/**
 * Chequeo de "en uso" para la biblioteca de medios: qué páginas usan el medio en su borrador o en su
 * versión publicada. (Las versiones viejas del historial no cuentan: al restaurarlas, un medio borrado
 * simplemente se omite.)
 */
export async function pageMediaUsage(db: DbExecutor, mediaId: string): Promise<string[]> {
  const [inBlocks, asShareImage] = await Promise.all([
    db
      .select({ title: pages.title })
      .from(pageVersions)
      .innerJoin(pages, eq(pages.id, pageVersions.pageId))
      .where(
        and(
          sql`JSON_SEARCH(${pageVersions.blocks}, 'one', ${mediaId}) IS NOT NULL`,
          sql`(${pages.draftVersionId} = ${pageVersions.id} OR ${pages.publishedVersionId} = ${pageVersions.id})`,
        ),
      ),
    db.select({ title: pages.title }).from(pages).where(eq(pages.seoImageId, mediaId)),
  ]);
  return [
    ...new Set([
      ...inBlocks.map((row) => `la página «${row.title}»`),
      ...asShareImage.map((row) => `la imagen para compartir de la página «${row.title}»`),
    ]),
  ];
}

/** Las páginas publicadas para el `sitemap.xml`, con la fecha de su versión publicada. */
export async function loadSitemapPages(
  db: DbExecutor,
): Promise<{ slug: string; isHome: boolean; publishedAt: Date | null }[]> {
  const rows = await db
    .select({
      slug: pages.slug,
      isHome: pages.isHome,
      publishedAt: pageVersions.publishedAt,
    })
    .from(pages)
    .leftJoin(pageVersions, eq(pageVersions.id, pages.publishedVersionId))
    .where(eq(pages.status, "published"))
    .orderBy(asc(pages.slug));
  return rows;
}
