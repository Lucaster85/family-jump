"use server";

import { z } from "zod";
import {
  archiveBundleGroup,
  archiveBundleOption,
  bundleGroupInputSchema,
  bundleOptionInputSchema,
  reorderBundleGroups,
  reorderBundleOptions,
  saveBundleGroup,
  saveBundleOption,
} from "@/core/catalog";
import { defineAction } from "@/modules/_shared/action";
import { asAction } from "../errors";
import { productScope } from "../scope";

/**
 * Grupos y opciones de combos y paquetes (plan de la etapa 3, paso CA3). `catalog.manage`,
 * transaccionales y vacían la caché de la web. Cada una verifica que el grupo y la opción sean del
 * producto indicado.
 */

const manage = { kind: "staff", permission: "catalog.manage" } as const;
const id = z.string().length(26);
const common = { access: manage, transactional: true, invalidatesWebContent: true } as const;

export const saveBundleGroupAction = defineAction({
  name: "catalog.bundleGroups.save",
  ...common,
  input: z.object({
    productId: id,
    id: id.optional(),
    group: bundleGroupInputSchema,
    /** Al crear: la primera opción del grupo (un grupo nunca queda vacío). */
    firstOption: bundleOptionInputSchema.optional(),
  }),
  handler: ({ productId, id: groupId, group, firstOption }, { db }) =>
    asAction(async () => ({
      id: await saveBundleGroup(db, productId, group, await productScope(), {
        groupId,
        firstOption,
      }),
    })),
});

export const archiveBundleGroupAction = defineAction({
  name: "catalog.bundleGroups.archive",
  ...common,
  input: z.object({ productId: id, id }),
  handler: ({ productId, id: groupId }, { db }) =>
    asAction(async () => archiveBundleGroup(db, productId, groupId, await productScope())),
});

export const reorderBundleGroupsAction = defineAction({
  name: "catalog.bundleGroups.reorder",
  ...common,
  input: z.object({ productId: id, ids: z.array(id).max(12) }),
  handler: ({ productId, ids }, { db }) =>
    asAction(async () => reorderBundleGroups(db, productId, ids, await productScope())),
});

export const saveBundleOptionAction = defineAction({
  name: "catalog.bundleOptions.save",
  ...common,
  input: z.object({
    productId: id,
    groupId: id,
    id: id.optional(),
    option: bundleOptionInputSchema,
  }),
  handler: ({ productId, groupId, id: optionId, option }, { db }) =>
    asAction(async () => ({
      id: await saveBundleOption(db, productId, groupId, option, await productScope(), optionId),
    })),
});

export const archiveBundleOptionAction = defineAction({
  name: "catalog.bundleOptions.archive",
  ...common,
  input: z.object({ productId: id, groupId: id, id }),
  handler: ({ productId, groupId, id: optionId }, { db }) =>
    asAction(async () =>
      archiveBundleOption(db, productId, groupId, optionId, await productScope()),
    ),
});

export const reorderBundleOptionsAction = defineAction({
  name: "catalog.bundleOptions.reorder",
  ...common,
  input: z.object({ productId: id, groupId: id, ids: z.array(id).max(20) }),
  handler: ({ productId, groupId, ids }, { db }) =>
    asAction(async () => reorderBundleOptions(db, productId, groupId, ids, await productScope())),
});
