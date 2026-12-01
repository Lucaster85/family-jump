import { desc } from "drizzle-orm";
import { getDb, type DbExecutor } from "@/core/db/client";
import { mediaAssets } from "@/core/db/schema";
import { getEnv } from "@/core/env";
import type { MediaItemView, VideoProvider } from "@/core/web";

type MediaRow = typeof mediaAssets.$inferSelect;

/** Pasa una fila de la base a lo que usan las pantallas: con las direcciones públicas ya armadas. */
export function toMediaView(row: MediaRow, baseUrl = getEnv().R2_PUBLIC_BASE_URL): MediaItemView {
  const base = baseUrl?.replace(/\/$/, "");
  const variants = [...(row.variants ?? [])].sort((a, b) => a.width - b.width);
  const urlOf = (key: string) => (base ? `${base}/${key}` : null);
  // Miniatura: la variante más chica que llegue a 480 px, o la más grande si ninguna llega.
  const thumb = variants.find((variant) => variant.width >= 480) ?? variants.at(-1);
  const largest = variants.at(-1);
  return {
    id: row.id,
    kind: row.kind as MediaItemView["kind"],
    altText: row.altText,
    tags: row.tags ?? [],
    thumbnailUrl: thumb ? urlOf(thumb.key) : null,
    fullUrl: largest ? urlOf(largest.key) : null,
    sources: variants.flatMap((variant) => {
      const url = urlOf(variant.key);
      return url ? [{ width: variant.width, url }] : [];
    }),
    width: row.width,
    height: row.height,
    provider: row.externalProvider as VideoProvider | null,
    externalId: row.externalId,
  };
}

/** Toda la biblioteca, lo más nuevo primero (los identificadores son ULID: ordenan por fecha). */
export async function listMedia(db: DbExecutor = getDb()): Promise<MediaItemView[]> {
  const rows = await db.select().from(mediaAssets).orderBy(desc(mediaAssets.id));
  return rows.map((row) => toMediaView(row));
}
