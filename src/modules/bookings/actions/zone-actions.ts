"use server";

import { z } from "zod";
import {
  archiveSlotTemplate,
  archiveZone,
  reorderSlotTemplates,
  reorderZones,
  saveSlotTemplate,
  saveZone,
  slotTemplateInputSchema,
  zoneInputSchema,
} from "@/core/bookings";
import { defineAction } from "@/modules/_shared/action";
import { asAction } from "../errors";

/**
 * Zonas y reglas de aforo (plan de la etapa 4, paso RS1). `bookings.setup`, transaccionales.
 */

const setup = { kind: "staff", permission: "bookings.setup" } as const;
const id = z.string().length(26);
const common = { access: setup, transactional: true } as const;

export const saveZoneAction = defineAction({
  name: "bookings.zones.save",
  ...common,
  input: z.object({ id: id.optional(), zone: zoneInputSchema }),
  handler: ({ id: zoneId, zone }, { db }) =>
    asAction(async () => ({ id: await saveZone(db, zone, zoneId) })),
});

export const archiveZoneAction = defineAction({
  name: "bookings.zones.archive",
  ...common,
  input: z.object({ id }),
  handler: ({ id: zoneId }, { db }) =>
    asAction(async () => {
      await archiveZone(db, zoneId);
    }),
});

export const reorderZonesAction = defineAction({
  name: "bookings.zones.reorder",
  ...common,
  input: z.object({ locationId: id, ids: z.array(id).max(100) }),
  handler: ({ locationId, ids }, { db }) => asAction(async () => reorderZones(db, locationId, ids)),
});

export const saveSlotTemplateAction = defineAction({
  name: "bookings.templates.save",
  ...common,
  input: z.object({ zoneId: id, id: id.optional(), template: slotTemplateInputSchema }),
  handler: ({ zoneId, id: templateId, template }, { db }) =>
    asAction(async () => ({
      id: (await saveSlotTemplate(db, zoneId, template, templateId)).id,
    })),
});

export const archiveSlotTemplateAction = defineAction({
  name: "bookings.templates.archive",
  ...common,
  input: z.object({ zoneId: id, id }),
  handler: ({ zoneId, id: templateId }, { db }) =>
    asAction(async () => {
      await archiveSlotTemplate(db, zoneId, templateId);
    }),
});

export const reorderSlotTemplatesAction = defineAction({
  name: "bookings.templates.reorder",
  ...common,
  input: z.object({ zoneId: id, ids: z.array(id).max(20) }),
  handler: ({ zoneId, ids }, { db }) =>
    asAction(async () => {
      await reorderSlotTemplates(db, zoneId, ids);
    }),
});
