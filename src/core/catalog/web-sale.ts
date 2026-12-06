import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import type { DbExecutor } from "../db/client";
import { products, productVariants } from "../db/schema";
import { CatalogError } from "./categories";

/**
 * La pausa rápida de la venta web (plan de la etapa 4, paso RS9, U12): el encargado prende o apaga la venta
 * web de un producto o un talle sin tocar nada más del producto.
 */

/** Los productos que se pueden vender en la web (saltos, combos y adicionales) con sus variantes. */
export async function listWebSaleProducts(db: DbExecutor, types: readonly string[]) {
  const rows = await db
    .select({
      id: products.id,
      name: products.name,
      type: products.type,
      sellWeb: products.sellWeb,
    })
    .from(products)
    .where(
      and(
        isNull(products.archivedAt),
        inArray(
          products.type,
          ["timed_service", "combo", "resale"].filter((t) => types.includes(t)),
        ),
      ),
    )
    .orderBy(asc(products.position), asc(products.name));
  const variants = rows.length
    ? await db
        .select({
          id: productVariants.id,
          productId: productVariants.productId,
          name: productVariants.name,
          isActive: productVariants.isActive,
        })
        .from(productVariants)
        .where(
          and(
            inArray(
              productVariants.productId,
              rows.map((r) => r.id),
            ),
            isNull(productVariants.archivedAt),
          ),
        )
        .orderBy(asc(productVariants.position))
    : [];
  return rows.map((row) => ({ ...row, variants: variants.filter((v) => v.productId === row.id) }));
}

async function requireProduct(db: DbExecutor, productId: string) {
  const [row] = await db
    .select()
    .from(products)
    .where(and(eq(products.id, productId), isNull(products.archivedAt)))
    .limit(1)
    .for("update");
  if (!row) throw new CatalogError("product_not_found", "Ese producto ya no se vende.");
  return row;
}

/** Prende o apaga "Se vende en la web" de un producto. Devuelve cómo estaba (para la auditoría). */
export async function quickSetWebSale(db: DbExecutor, productId: string, sellWeb: boolean) {
  const product = await requireProduct(db, productId);
  await db.update(products).set({ sellWeb }).where(eq(products.id, productId));
  return { name: product.name, before: product.sellWeb };
}

/** Prende o apaga un talle (o variante): apagado, no se vende ni en la web ni en el local. */
export async function quickSetVariantActive(
  db: DbExecutor,
  productId: string,
  variantId: string,
  isActive: boolean,
) {
  const product = await requireProduct(db, productId);
  const [variant] = await db
    .select()
    .from(productVariants)
    .where(
      and(
        eq(productVariants.id, variantId),
        eq(productVariants.productId, productId),
        isNull(productVariants.archivedAt),
      ),
    )
    .limit(1);
  if (!variant) throw new CatalogError("variant_not_found", "Esa variante no es de ese producto.");
  await db.update(productVariants).set({ isActive }).where(eq(productVariants.id, variantId));
  return { name: `${product.name} ${variant.name}`, before: variant.isActive };
}
