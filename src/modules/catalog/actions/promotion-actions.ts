"use server";

import { z } from "zod";
import { auditActorOf } from "@/core/audit/audit";
import {
  addCategoryToPromotion,
  archivePromotion,
  createPromotion,
  MAX_PROMOTION_PRODUCTS,
  promotionInputSchema,
  reorderPromotions,
  setPromotionActive,
  setPromotionProducts,
  updatePromotion,
  type PromotionContext,
} from "@/core/catalog";
import type { AuthorizedActor } from "@/core/auth/authorize";
import type { DbExecutor } from "@/core/db/client";
import { businessTimeZone } from "@/core/hours";
import { defineAction } from "@/modules/_shared/action";
import { asAction } from "../errors";
import { productScope } from "../scope";

/**
 * Promociones (plan de la etapa 3, paso CA5). Todas exigen `promotions.manage` (no `catalog.manage`: quien
 * carga promociones elige productos con el lookup), son transaccionales, vacían la caché de la web y
 * registran en `audit_log` qué cambió, porque cambian lo que se cobra.
 */

const manage = { kind: "staff", permission: "promotions.manage" } as const;
const id = z.string().length(26);
const productIds = z.array(id).max(MAX_PROMOTION_PRODUCTS);
const common = { access: manage, transactional: true, invalidatesWebContent: true } as const;

async function contextOf(db: DbExecutor, staff: AuthorizedActor | null): Promise<PromotionContext> {
  return {
    actor: auditActorOf(staff!),
    timeZone: await businessTimeZone(db),
    scope: await productScope(),
  };
}

export const createPromotionAction = defineAction({
  name: "promotions.create",
  ...common,
  idempotent: true,
  input: z.object({ promotion: promotionInputSchema, productIds, isActive: z.boolean() }),
  handler: ({ promotion, productIds: ids, isActive }, { db, staff }) =>
    asAction(async () => ({
      id: await createPromotion(
        db,
        promotion,
        { productIds: ids, isActive },
        await contextOf(db, staff),
      ),
    })),
});

export const updatePromotionAction = defineAction({
  name: "promotions.update",
  ...common,
  input: z.object({ id, promotion: promotionInputSchema }),
  handler: ({ id: promotionId, promotion }, { db, staff }) =>
    asAction(async () => updatePromotion(db, promotionId, promotion, await contextOf(db, staff))),
});

export const setPromotionActiveAction = defineAction({
  name: "promotions.setActive",
  ...common,
  input: z.object({ id, active: z.boolean() }),
  handler: ({ id: promotionId, active }, { db, staff }) =>
    asAction(async () => setPromotionActive(db, promotionId, active, await contextOf(db, staff))),
});

export const archivePromotionAction = defineAction({
  name: "promotions.archive",
  ...common,
  input: z.object({ id }),
  handler: ({ id: promotionId }, { db, staff }) =>
    asAction(async () => archivePromotion(db, promotionId, await contextOf(db, staff))),
});

export const reorderPromotionsAction = defineAction({
  name: "promotions.reorder",
  ...common,
  input: z.object({ ids: z.array(id).max(1000) }),
  handler: ({ ids }, { db, staff }) =>
    asAction(async () => reorderPromotions(db, ids, await contextOf(db, staff))),
});

export const setPromotionProductsAction = defineAction({
  name: "promotions.setProducts",
  ...common,
  input: z.object({ id, productIds }),
  handler: ({ id: promotionId, productIds: ids }, { db, staff }) =>
    asAction(async () => setPromotionProducts(db, promotionId, ids, await contextOf(db, staff))),
});

export const addCategoryToPromotionAction = defineAction({
  name: "promotions.addCategory",
  ...common,
  input: z.object({ id, categoryId: id }),
  handler: ({ id: promotionId, categoryId }, { db, staff }) =>
    asAction(async () => ({
      added: await addCategoryToPromotion(db, promotionId, categoryId, await contextOf(db, staff)),
    })),
});
