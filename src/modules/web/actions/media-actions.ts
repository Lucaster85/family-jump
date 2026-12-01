"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/core/db/client";
import { mediaAssets, type MediaVariant } from "@/core/db/schema";
import { withTransaction } from "@/core/db/transaction";
import { newId } from "@/core/ids";
import { getStorage, ImageError, storePublicImage } from "@/core/storage";
import { findMediaUsage, normalizeTags, parseVideoUrl } from "@/core/web";
import { defineAction } from "@/modules/_shared/action";
import { ActionError } from "@/modules/_shared/errors";

const access = { kind: "staff", permission: "media.manage" } as const;
const id = z.string().length(26);
const altText = z.string().trim().max(300, "El texto alternativo tiene como máximo 300 caracteres");
const tags = z.array(z.string().max(80)).max(30).default([]);

const notFound = () => new ActionError("not_found", "Ese medio ya no existe.");

/**
 * Sube una imagen: se valida por contenido (solo JPG, PNG o WebP; sin SVG), hasta 10 MB, se re-codifica
 * en tres anchos y se le descartan los metadatos (ubicación incluida). Los archivos los guarda el
 * almacenamiento antes de abrir la transacción (nunca se llama a un servicio externo adentro de una).
 */
export const uploadMediaAction = defineAction({
  name: "media.upload",
  access,
  input: z.object({ file: z.instanceof(File), altText: altText.default(""), tags }),
  handler: async ({ file, altText, tags }) => {
    const storage = (() => {
      try {
        return getStorage();
      } catch {
        throw new ActionError(
          "storage_unavailable",
          "No se pudo guardar la imagen: el almacenamiento no está configurado.",
        );
      }
    })();
    let stored;
    try {
      stored = await storePublicImage(storage, Buffer.from(await file.arrayBuffer()));
    } catch (error) {
      if (error instanceof ImageError) throw new ActionError(error.code, error.message);
      throw new ActionError("storage_unavailable", "No se pudo guardar la imagen. Probá de nuevo.");
    }
    const variants: MediaVariant[] = stored.variants.map(({ width, height, key }) => ({
      width,
      height,
      key,
    }));
    const largest = variants[variants.length - 1];
    const mediaId = newId();
    try {
      await withTransaction(
        async (tx) => {
          await tx.insert(mediaAssets).values({
            id: mediaId,
            kind: "image",
            variants,
            mime: "image/webp",
            sizeBytes: file.size,
            width: largest.width,
            height: largest.height,
            altText,
            tags: normalizeTags(tags),
          });
        },
        { db: getDb() },
      );
    } catch (error) {
      // La base falló: no quedan archivos sueltos.
      await Promise.allSettled(variants.map((variant) => storage.delete("public", variant.key)));
      throw error;
    }
    return { id: mediaId };
  },
});

/** Agrega un video de YouTube o Vimeo. Solo se guarda el identificador, nunca la dirección ni HTML. */
export const addVideoAction = defineAction({
  name: "media.addVideo",
  access,
  input: z.object({
    url: z.string().trim().min(1, "Falta la dirección").max(500),
    altText: altText.default(""),
    tags,
  }),
  transactional: true,
  handler: async ({ url, altText, tags }, { db }) => {
    const video = parseVideoUrl(url);
    if (!video)
      throw new ActionError(
        "invalid_video",
        "Solo se aceptan videos de YouTube o Vimeo. Pegá la dirección del video, empezando con https://",
      );
    const mediaId = newId();
    await db.insert(mediaAssets).values({
      id: mediaId,
      kind: "video_embed",
      externalProvider: video.provider,
      externalId: video.id,
      altText,
      tags: normalizeTags(tags),
    });
    return { id: mediaId };
  },
});

export const updateMediaAction = defineAction({
  name: "media.update",
  invalidatesWebContent: true,
  access,
  input: z.object({ id, altText, tags }),
  transactional: true,
  handler: async ({ id, altText, tags }, { db }) => {
    const [row] = await db
      .select({ id: mediaAssets.id })
      .from(mediaAssets)
      .where(eq(mediaAssets.id, id));
    if (!row) throw notFound();
    await db
      .update(mediaAssets)
      .set({ altText, tags: normalizeTags(tags) })
      .where(eq(mediaAssets.id, id));
  },
});

/** Un medio en uso (en una página o un banner, borradores incluidos) no se borra. */
export const deleteMediaAction = defineAction({
  name: "media.delete",
  invalidatesWebContent: true,
  access,
  input: z.object({ id }),
  handler: async ({ id }) => {
    const db = getDb();
    const keys = await withTransaction(
      async (tx) => {
        const [row] = await tx.select().from(mediaAssets).where(eq(mediaAssets.id, id));
        if (!row) throw notFound();
        const usage = await findMediaUsage(tx, id);
        if (usage.length > 0)
          throw new ActionError(
            "in_use",
            `Está en uso en: ${usage.slice(0, 3).join(", ")}${usage.length > 3 ? " y más" : ""}. Sacalo de ahí antes de borrarlo.`,
          );
        await tx.delete(mediaAssets).where(eq(mediaAssets.id, id));
        return (row.variants ?? []).map((variant) => variant.key);
      },
      { db },
    );
    // Los archivos se borran después de confirmar la base. Si falla, quedan huérfanos pero la web no se rompe.
    if (keys.length > 0) {
      try {
        const storage = getStorage();
        await Promise.allSettled(keys.map((key) => storage.delete("public", key)));
      } catch {
        // Sin almacenamiento configurado no hay nada que borrar.
      }
    }
  },
});
