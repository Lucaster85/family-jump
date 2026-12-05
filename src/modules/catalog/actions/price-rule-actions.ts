"use server";

import { z } from "zod";
import {
  archivePriceRule,
  loadWeekMap,
  priceRuleInputSchema,
  reorderPriceRules,
  savePriceRule,
} from "@/core/catalog";
import { isValidDateOnly } from "@/core/dates";
import { defineAction } from "@/modules/_shared/action";
import { asAction } from "../errors";
import { productScope } from "../scope";

/**
 * Reglas de precio y mapa de la semana (plan de la etapa 3, paso CA4). `catalog.manage`; las que
 * escriben son transaccionales, dejan su fila en el historial y vacían la caché de la web.
 */

const manage = { kind: "staff", permission: "catalog.manage" } as const;
const id = z.string().length(26);
const common = { access: manage, transactional: true, invalidatesWebContent: true } as const;

export const savePriceRuleAction = defineAction({
  name: "catalog.priceRules.save",
  ...common,
  input: z.object({ productId: id, id: id.optional(), rule: priceRuleInputSchema }),
  handler: ({ productId, id: ruleId, rule }, { db }) =>
    asAction(async () => ({
      id: await savePriceRule(db, productId, rule, await productScope(), ruleId),
    })),
});

export const archivePriceRuleAction = defineAction({
  name: "catalog.priceRules.archive",
  ...common,
  input: z.object({ productId: id, id }),
  handler: ({ productId, id: ruleId }, { db }) =>
    asAction(async () => archivePriceRule(db, productId, ruleId, await productScope())),
});

export const reorderPriceRulesAction = defineAction({
  name: "catalog.priceRules.reorder",
  ...common,
  input: z.object({ productId: id, ids: z.array(id).max(30) }),
  handler: ({ productId, ids }, { db }) =>
    asAction(async () => reorderPriceRules(db, productId, ids, await productScope())),
});

/** Consulta de solo lectura: el mapa de la semana para otra semana, sede o modalidad. */
export const getWeekMapAction = defineAction({
  name: "catalog.priceRules.weekMap",
  access: manage,
  input: z.object({
    productId: id,
    date: z.string().refine(isValidDateOnly, "La fecha no es válida"),
    variantId: id.nullable(),
    locationId: id.nullable(),
  }),
  handler: ({ productId, date, variantId, locationId }, { db }) =>
    asAction(async () =>
      loadWeekMap(db, productId, { date, variantId, locationId }, await productScope()),
    ),
});
