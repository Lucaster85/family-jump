"use server";

import { z } from "zod";
import { audit, auditActorOf } from "@/core/audit";
import { quickSetVariantActive, quickSetWebSale } from "@/core/catalog";
import { defineAction } from "@/modules/_shared/action";
import { asAction } from "../errors";

/**
 * Venta web (plan de la etapa 4, paso RS9): pausar o volver a vender por la web un producto o un talle.
 * `catalog.web_pause`, en un puesto del local, **siempre con el PIN** de quien lo hace; queda en la
 * auditoría y la web lo ve en el pedido siguiente. No toca nada más del producto.
 */

const id = z.string().length(26);
const always = { mode: "always", permission: "catalog.web_pause" } as const;

export const quickSetWebSaleAction = defineAction({
  name: "catalog.webSale.product",
  access: { kind: "staff", permission: "catalog.web_pause" },
  approval: always,
  transactional: true,
  invalidatesWebContent: true,
  input: z.object({ productId: id, sellWeb: z.boolean() }),
  handler: ({ productId, sellWeb }, { db, staff }) =>
    asAction(async () => {
      const result = await quickSetWebSale(db, productId, sellWeb);
      await audit(db as never, {
        actor: auditActorOf(staff!),
        action: sellWeb ? "catalog.web_sale_resumed" : "catalog.web_sale_paused",
        entityType: "product",
        entityId: productId,
        before: { name: result.name, sellWeb: result.before },
        after: { name: result.name, sellWeb },
      });
    }),
});

export const quickSetVariantActiveAction = defineAction({
  name: "catalog.webSale.variant",
  access: { kind: "staff", permission: "catalog.web_pause" },
  approval: always,
  transactional: true,
  invalidatesWebContent: true,
  input: z.object({ productId: id, variantId: id, isActive: z.boolean() }),
  handler: ({ productId, variantId, isActive }, { db, staff }) =>
    asAction(async () => {
      const result = await quickSetVariantActive(db, productId, variantId, isActive);
      await audit(db as never, {
        actor: auditActorOf(staff!),
        action: isActive ? "catalog.variant_resumed" : "catalog.variant_paused",
        entityType: "product_variant",
        entityId: variantId,
        before: { name: result.name, isActive: result.before },
        after: { name: result.name, isActive },
      });
    }),
});
