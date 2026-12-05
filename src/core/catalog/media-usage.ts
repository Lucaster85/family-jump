import { eq } from "drizzle-orm";
import type { DbExecutor } from "../db/client";
import { products, promotions } from "../db/schema";

/**
 * Dónde usa un medio el catálogo (R20): la imagen de un producto o de una promoción. Lo suma
 * `src/core/web/media-usage.ts`: una foto en uso no se borra ("La usa el producto «Medias»"). Cuentan
 * también los archivados: siguen apuntando a la foto y se pueden restaurar.
 */
export async function catalogMediaUsage(db: DbExecutor, mediaId: string): Promise<string[]> {
  const [productRows, promotionRows] = await Promise.all([
    db
      .select({ name: products.name, archivedAt: products.archivedAt })
      .from(products)
      .where(eq(products.imageMediaId, mediaId)),
    db
      .select({ name: promotions.name, archivedAt: promotions.archivedAt })
      .from(promotions)
      .where(eq(promotions.imageMediaId, mediaId)),
  ]);
  const archived = (row: { archivedAt: Date | null }) => (row.archivedAt ? " (archivado)" : "");
  return [
    ...productRows.map((row) => `el producto «${row.name}»${archived(row)}`),
    ...promotionRows.map((row) => `la promoción «${row.name}»${archived(row)}`),
  ];
}
