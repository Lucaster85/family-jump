"use server";

import { z } from "zod";
import {
  archiveBusinessUnit,
  archiveCategory,
  businessUnitInputSchema,
  categoryInputSchema,
  reorderBusinessUnits,
  reorderCategories,
  saveBusinessUnit,
  saveCategory,
} from "@/core/catalog";
import { defineAction } from "@/modules/_shared/action";
import { asAction } from "../errors";

/**
 * Unidades de negocio y categorías (plan de la etapa 3, paso CA1). Todas exigen `catalog.manage` y son
 * transaccionales. El catálogo es núcleo: no depende de ningún módulo (R1).
 */

const manage = { kind: "staff", permission: "catalog.manage" } as const;
const id = z.string().length(26);
/** Lista completa en el orden nuevo (una lista de este tamaño ya es muchísimo para una pantalla). */
const order = z.array(id).max(500);

export const saveBusinessUnitAction = defineAction({
  name: "catalog.businessUnits.save",
  access: manage,
  transactional: true,
  input: z.object({ id: id.optional(), unit: businessUnitInputSchema }),
  handler: ({ id: unitId, unit }, { db }) =>
    asAction(async () => ({ id: await saveBusinessUnit(db, unit, unitId) })),
});

export const archiveBusinessUnitAction = defineAction({
  name: "catalog.businessUnits.archive",
  access: manage,
  transactional: true,
  input: z.object({ id }),
  handler: ({ id: unitId }, { db }) => asAction(() => archiveBusinessUnit(db, unitId)),
});

export const reorderBusinessUnitsAction = defineAction({
  name: "catalog.businessUnits.reorder",
  access: manage,
  transactional: true,
  input: z.object({ ids: order }),
  handler: ({ ids }, { db }) => asAction(() => reorderBusinessUnits(db, ids)),
});

export const saveCategoryAction = defineAction({
  name: "catalog.categories.save",
  access: manage,
  transactional: true,
  input: z.object({ id: id.optional(), category: categoryInputSchema }),
  handler: ({ id: categoryId, category }, { db }) =>
    asAction(async () => ({ id: await saveCategory(db, category, categoryId) })),
});

export const archiveCategoryAction = defineAction({
  name: "catalog.categories.archive",
  access: manage,
  transactional: true,
  input: z.object({ id }),
  handler: ({ id: categoryId }, { db }) => asAction(() => archiveCategory(db, categoryId)),
});

export const reorderCategoriesAction = defineAction({
  name: "catalog.categories.reorder",
  access: manage,
  transactional: true,
  input: z.object({ parentId: id.nullable(), ids: order }),
  handler: ({ parentId, ids }, { db }) => asAction(() => reorderCategories(db, parentId, ids)),
});
