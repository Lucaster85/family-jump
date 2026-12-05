"use server";

import { z } from "zod";
import {
  describeOption,
  getProductDetail,
  isBundleType,
  listActiveLocations,
  listBundleGroups,
} from "@/core/catalog";
import { fromLocalInput, nowUtc } from "@/core/dates";
import { businessTimeZone } from "@/core/hours";
import { QuoteError } from "@/core/pricing/quote";
import { defineAction } from "@/modules/_shared/action";
import { ActionError } from "@/modules/_shared/errors";
import { asAction } from "../errors";
import { quoteCart } from "../pricing";
import { productScope } from "../scope";

/**
 * "Probar precios" (plan de la etapa 3, paso CA6): una compra de prueba que calcula el **servidor** con
 * `quoteCart`, el mismo cálculo que van a usar la reserva y la caja. Solo lectura.
 */

const manage = { kind: "staff", permission: "catalog.manage" } as const;
const id = z.string().length(26);
const localInstant = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "La fecha y hora no es válida");

export const quotePreviewAction = defineAction({
  name: "catalog.quotePreview",
  access: manage,
  rateLimit: { limit: 60, windowSeconds: 60 },
  input: z.object({
    lines: z
      .array(
        z.object({
          productId: id,
          variantId: id.nullable().default(null),
          quantity: z.number().int().min(1).max(500).optional(),
          persons: z.number().int().min(1).max(500).optional(),
          // Un producto tiene hasta 12 grupos: más claves es un pedido armado a mano.
          selections: z
            .record(id, z.array(id).max(20))
            .refine((value) => Object.keys(value).length <= 12, "Demasiadas elecciones")
            .optional(),
        }),
      )
      .min(1, "Agregá al menos un producto")
      .max(50),
    /** Para cuándo es la visita (hora del negocio). */
    visitAt: localInstant,
    /** Momento de la compra (hora del negocio); vacío: ahora. */
    purchasedAt: localInstant.or(z.literal("")).default(""),
    locationId: id.nullable().default(null),
    channel: z.enum(["web", "pos"]),
  }),
  handler: (input, { db }) =>
    asAction(async () => {
      const timeZone = await businessTimeZone(db);
      const locations = await listActiveLocations(db);
      const locationId = input.locationId ?? (locations.length === 1 ? locations[0].id : null);
      if (!locationId || !locations.some((l) => l.id === locationId))
        throw new ActionError("location_required", "Elegí la sede de la venta.");
      const useAt = fromLocalInput(input.visitAt, timeZone);
      try {
        return await quoteCart(db, {
          lines: input.lines.map((line) => ({ ...line, useAt })),
          locationId,
          purchasedAt: input.purchasedAt ? fromLocalInput(input.purchasedAt, timeZone) : nowUtc(),
          channel: input.channel,
        });
      } catch (error) {
        if (error instanceof QuoteError) throw new ActionError(error.code, error.message);
        throw error;
      }
    }),
});

/** Lo que hace falta para armar una línea de prueba: el tipo, las variantes y los grupos con sus opciones. */
export const quoteProductOptionsAction = defineAction({
  name: "catalog.quoteProductOptions",
  access: manage,
  input: z.object({ productId: id }),
  handler: ({ productId }, { db }) =>
    asAction(async () => {
      const detail = await getProductDetail(db, productId, await productScope());
      if (!detail) throw new ActionError("product_not_found", "Ese producto ya no existe.");
      const { product, variants } = detail;
      const groups = isBundleType(product.type) ? await listBundleGroups(db, productId) : [];
      return {
        type: product.type,
        variants: variants.map((v) => ({ id: v.id, name: v.name, isActive: v.isActive })),
        groups: groups.map((g) => ({
          id: g.id,
          name: g.name,
          minChoices: g.minChoices,
          maxChoices: g.maxChoices,
          options: g.options.map((o) => ({
            id: o.id,
            label: describeOption(o, isBundleType(product.type) ? product.type : "combo"),
            isDefault: o.isDefault,
          })),
        })),
      };
    }),
});
