"use server";

import { z } from "zod";
import {
  archiveProduct,
  archiveVariant,
  createProduct,
  newProductSchema,
  productDataSchema,
  reorderProducts,
  reorderVariants,
  restoreProduct,
  saveVariant,
  setVariantActive,
  updateProduct,
  variantInputSchema,
} from "@/core/catalog";
import { defineAction } from "@/modules/_shared/action";
import { asAction } from "../errors";
import { productScope } from "../scope";

/**
 * Productos y variantes (plan de la etapa 3, paso CA2). Todas exigen `catalog.manage`, son
 * transaccionales y vacían la caché de la web (lo que se vende se muestra en los bloques de precios).
 * Los tipos atados a un módulo apagado no se crean ni se editan (R1): lo valida el núcleo con el alcance.
 */

const manage = { kind: "staff", permission: "catalog.manage" } as const;
const id = z.string().length(26);
const order = z.array(id).max(2000);
const common = { access: manage, transactional: true, invalidatesWebContent: true } as const;

export const createProductAction = defineAction({
  name: "catalog.products.create",
  ...common,
  idempotent: true,
  input: z.object({ product: newProductSchema }),
  handler: ({ product }, { db }) =>
    asAction(async () => ({ id: await createProduct(db, product, await productScope()) })),
});

export const updateProductAction = defineAction({
  name: "catalog.products.update",
  ...common,
  input: z.object({ id, product: productDataSchema }),
  handler: ({ id: productId, product }, { db }) =>
    asAction(async () => updateProduct(db, productId, product, await productScope())),
});

export const archiveProductAction = defineAction({
  name: "catalog.products.archive",
  ...common,
  input: z.object({ id }),
  handler: ({ id: productId }, { db }) =>
    asAction(async () => archiveProduct(db, productId, await productScope())),
});

export const restoreProductAction = defineAction({
  name: "catalog.products.restore",
  ...common,
  input: z.object({ id }),
  handler: ({ id: productId }, { db }) =>
    asAction(async () => restoreProduct(db, productId, await productScope())),
});

export const reorderProductsAction = defineAction({
  name: "catalog.products.reorder",
  ...common,
  input: z.object({ categoryId: id, ids: order }),
  handler: ({ categoryId, ids }, { db }) =>
    asAction(async () => reorderProducts(db, categoryId, ids, await productScope())),
});

export const saveVariantAction = defineAction({
  name: "catalog.variants.save",
  ...common,
  input: z.object({ productId: id, id: id.optional(), variant: variantInputSchema }),
  handler: ({ productId, id: variantId, variant }, { db }) =>
    asAction(async () => ({
      id: await saveVariant(db, productId, variant, await productScope(), variantId),
    })),
});

export const archiveVariantAction = defineAction({
  name: "catalog.variants.archive",
  ...common,
  input: z.object({ productId: id, id }),
  handler: ({ productId, id: variantId }, { db }) =>
    asAction(async () => archiveVariant(db, productId, variantId, await productScope())),
});

export const setVariantActiveAction = defineAction({
  name: "catalog.variants.setActive",
  ...common,
  input: z.object({ productId: id, id, active: z.boolean() }),
  handler: ({ productId, id: variantId, active }, { db }) =>
    asAction(async () => setVariantActive(db, productId, variantId, active, await productScope())),
});

export const reorderVariantsAction = defineAction({
  name: "catalog.variants.reorder",
  ...common,
  input: z.object({ productId: id, ids: z.array(id).max(20) }),
  handler: ({ productId, ids }, { db }) =>
    asAction(async () => reorderVariants(db, productId, ids, await productScope())),
});
