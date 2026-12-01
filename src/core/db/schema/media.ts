import { index, int, json, mysqlTable, varchar } from "drizzle-orm/mysql-core";
import { auditColumns, primaryKeyColumn } from "../columns";

/** Una variante (tamaño) de una imagen guardada en el espacio público. */
export interface MediaVariant {
  width: number;
  height: number;
  key: string;
}

/**
 * Biblioteca de medios de la web (1.6). Dos clases: `image` (archivo en el espacio público, en tres
 * anchos) y `video_embed` (video de YouTube o Vimeo, solo por identificador: no se sube ni se guarda
 * ningún archivo).
 */
export const mediaAssets = mysqlTable(
  "media_assets",
  {
    id: primaryKeyColumn(),
    kind: varchar("kind", { length: 20 }).notNull(),
    /** Imágenes: las variantes generadas, de menor a mayor. */
    variants: json("variants").$type<MediaVariant[]>(),
    mime: varchar("mime", { length: 60 }),
    sizeBytes: int("size_bytes"),
    width: int("width"),
    height: int("height"),
    /** Videos: `youtube` o `vimeo`, y el identificador (no la dirección). */
    externalProvider: varchar("external_provider", { length: 20 }),
    externalId: varchar("external_id", { length: 40 }),
    altText: varchar("alt_text", { length: 300 }).notNull().default(""),
    /** Etiquetas de texto libre para encontrar el medio (no hay carpetas). */
    tags: json("tags").$type<string[]>().notNull(),
    ...auditColumns(),
  },
  (table) => [index("media_assets_kind_idx").on(table.kind)],
);
