"use server";

import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import type { DbExecutor } from "@/core/db/client";
import { mediaAssets, navigationItems, pages, pageVersions } from "@/core/db/schema";
import { newId } from "@/core/ids";
import {
  BLOCK_TYPES,
  SEO_DESCRIPTION_MAX,
  SEO_TITLE_MAX,
  blocksMediaIds,
  isBlockType,
  parseBlocks,
  slugSchema,
  slugify,
  type Block,
  type BlockProblem,
} from "@/core/web";
import {
  getPage,
  publishBlocks,
  restoreVersion,
  saveDraft,
  unpublishPage,
} from "@/core/web/page-store";
import { defineAction } from "@/modules/_shared/action";
import { ActionError } from "@/modules/_shared/errors";

const access = { kind: "staff", permission: "web.manage" } as const;
const id = z.string().length(26);
const title = z
  .string()
  .trim()
  .min(1, "Falta el título")
  .max(150, "El título tiene como máximo 150 caracteres");
const blocksInput = z.array(z.unknown()).max(100);

const notFound = () => new ActionError("not_found", "Esa página ya no existe.");

function problemsError(problems: BlockProblem[]): ActionError {
  const first = problems[0];
  const where = first.position > 0 ? `Bloque ${first.position}: ` : "";
  const more = problems.length > 1 ? ` (y ${problems.length - 1} más)` : "";
  return new ActionError("invalid_blocks", `${where}${first.message}${more}`);
}

/** Todos los medios que usan los bloques tienen que existir, y un bloque de imagen solo acepta imágenes. */
async function checkMedia(db: DbExecutor, blocks: readonly Block[]): Promise<void> {
  const ids = blocksMediaIds(blocks);
  if (ids.length === 0) return;
  const rows = await db
    .select({ id: mediaAssets.id, kind: mediaAssets.kind })
    .from(mediaAssets)
    .where(inArray(mediaAssets.id, ids));
  const byId = new Map(rows.map((row) => [row.id, row.kind]));
  const problems: BlockProblem[] = [];
  blocks.forEach((block, index) => {
    if (!isBlockType(block.type)) return;
    for (const mediaId of BLOCK_TYPES[block.type].mediaIds(block.data)) {
      const kind = byId.get(mediaId);
      if (!kind)
        problems.push({
          position: index + 1,
          message: "La foto o el video elegido ya no existe en la biblioteca",
        });
      // Solo la portada acepta un video; el resto de los bloques usa fotos.
      else if (block.type !== "hero" && kind !== "image")
        problems.push({
          position: index + 1,
          message: "Este bloque necesita una foto, no un video",
        });
    }
  });
  if (problems.length > 0) throw problemsError(problems);
}

function validBlocks(input: unknown[], mode: "draft" | "publish"): Block[] {
  const parsed = parseBlocks(input, mode);
  if (!parsed.ok) throw problemsError(parsed.problems);
  return parsed.blocks;
}

async function assertSlugFree(db: DbExecutor, slug: string, exceptId?: string) {
  const [taken] = await db.select({ id: pages.id }).from(pages).where(eq(pages.slug, slug));
  if (taken && taken.id !== exceptId)
    throw new ActionError("slug_taken", "Ya hay una página con esa dirección. Elegí otra.");
}

export const createPageAction = defineAction({
  name: "pages.create",
  access,
  input: z.object({ title, slug: z.string().trim().optional() }),
  transactional: true,
  handler: async ({ title, slug }, { db }) => {
    const parsedSlug = slugSchema.safeParse(slug || slugify(title));
    if (!parsedSlug.success)
      throw new ActionError(
        "invalid_slug",
        parsedSlug.error.issues[0]?.message ?? "La dirección no es válida",
      );
    const finalSlug = parsedSlug.data;
    await assertSlugFree(db, finalSlug);
    const pageId = newId();
    await db.insert(pages).values({ id: pageId, slug: finalSlug, title, status: "draft" });
    await saveDraft(db, pageId, []);
    return { id: pageId };
  },
});

export const updatePageAction = defineAction({
  name: "pages.update",
  invalidatesWebContent: true,
  access,
  input: z.object({
    id,
    title,
    slug: slugSchema,
    isHome: z.boolean(),
    // SEO: lo que se ve en Google y al compartir el link. Sin mandarlo, no se toca.
    seoTitle: z
      .string()
      .trim()
      .max(SEO_TITLE_MAX, `El título para buscadores tiene como máximo ${SEO_TITLE_MAX} caracteres`)
      .optional(),
    seoDescription: z
      .string()
      .trim()
      .max(
        SEO_DESCRIPTION_MAX,
        `La descripción tiene como máximo ${SEO_DESCRIPTION_MAX} caracteres`,
      )
      .optional(),
    seoImageId: id.nullable().optional(),
  }),
  transactional: true,
  handler: async ({ id, title, slug, isHome, seoTitle, seoDescription, seoImageId }, { db }) => {
    const page = await getPage(db, id);
    if (!page) throw notFound();
    await assertSlugFree(db, slug, id);
    if (seoImageId) {
      const [image] = await db
        .select({ kind: mediaAssets.kind })
        .from(mediaAssets)
        .where(eq(mediaAssets.id, seoImageId));
      if (!image)
        throw new ActionError(
          "media_missing",
          "La imagen para compartir ya no existe en la biblioteca.",
        );
      if (image.kind !== "image")
        throw new ActionError(
          "media_not_image",
          "Para compartir hace falta una foto, no un video.",
        );
    }
    // Una sola página de inicio: se saca de las demás en la misma transacción.
    if (isHome) await db.update(pages).set({ isHome: false }).where(eq(pages.isHome, true));
    await db
      .update(pages)
      .set({
        title,
        slug,
        isHome,
        ...(seoTitle !== undefined ? { seoTitle: seoTitle || null } : {}),
        ...(seoDescription !== undefined ? { seoDescription: seoDescription || null } : {}),
        ...(seoImageId !== undefined ? { seoImageId } : {}),
      })
      .where(eq(pages.id, id));
  },
});

/** Guarda a medio hacer: respeta los límites y los links seguros, pero no pide todo lo obligatorio. */
export const saveDraftAction = defineAction({
  name: "pages.saveDraft",
  access,
  input: z.object({ id, blocks: blocksInput }),
  transactional: true,
  handler: async ({ id, blocks }, { db }) => {
    if (!(await getPage(db, id))) throw notFound();
    const valid = validBlocks(blocks, "draft");
    await checkMedia(db, valid);
    await saveDraft(db, id, valid);
  },
});

/** Publica: valida todo lo obligatorio y pasa el borrador a ser lo que se ve en la web. */
export const publishPageAction = defineAction({
  name: "pages.publish",
  invalidatesWebContent: true,
  access,
  input: z.object({ id, blocks: blocksInput, note: z.string().trim().max(200).optional() }),
  transactional: true,
  handler: async ({ id, blocks, note }, { db }) => {
    if (!(await getPage(db, id))) throw notFound();
    const valid = validBlocks(blocks, "publish");
    await checkMedia(db, valid);
    await publishBlocks(db, id, valid, note);
  },
});

export const unpublishPageAction = defineAction({
  name: "pages.unpublish",
  invalidatesWebContent: true,
  access,
  input: z.object({ id }),
  transactional: true,
  handler: async ({ id }, { db }) => {
    if (!(await getPage(db, id))) throw notFound();
    await unpublishPage(db, id);
  },
});

export const deletePageAction = defineAction({
  name: "pages.delete",
  invalidatesWebContent: true,
  access,
  input: z.object({ id }),
  transactional: true,
  handler: async ({ id }, { db }) => {
    if (!(await getPage(db, id))) throw notFound();
    // Las entradas del menú que llevaban a esta página se van con ella.
    await db.delete(navigationItems).where(eq(navigationItems.pageId, id));
    await db.delete(pageVersions).where(eq(pageVersions.pageId, id));
    await db.delete(pages).where(eq(pages.id, id));
  },
});

/**
 * Vuelve a una versión publicada: la copia al borrador (reemplaza el borrador actual) para poder
 * revisarla y publicarla de nuevo. No toca la versión elegida ni lo que se ve en la web.
 */
export const restoreVersionAction = defineAction({
  name: "pages.restoreVersion",
  access,
  input: z.object({ id, versionId: id }),
  transactional: true,
  handler: async ({ id, versionId }, { db }) => {
    if (!(await getPage(db, id))) throw notFound();
    const result = await restoreVersion(db, id, versionId);
    if (!result)
      throw new ActionError(
        "version_not_found",
        "Esa versión no existe o no es una versión publicada de esta página.",
      );
    return result;
  },
});
