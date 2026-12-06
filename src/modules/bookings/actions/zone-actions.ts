"use server";

import { z } from "zod";
import {
  archiveSlotTemplate,
  archiveZone,
  enqueueSlotSync,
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
 * Zonas y reglas de aforo (plan de la etapa 4, paso RS1). `bookings.setup`, transaccionales. Desde RS2,
 * cada cambio encola la regeneración de las franjas de su sede en la misma transacción.
 */

const setup = { kind: "staff", permission: "bookings.setup" } as const;
const id = z.string().length(26);
const common = { access: setup, transactional: true } as const;

export const saveZoneAction = defineAction({
  name: "bookings.zones.save",
  ...common,
  input: z.object({ id: id.optional(), zone: zoneInputSchema }),
  handler: ({ id: zoneId, zone }, { db }) =>
    asAction(async () => {
      const id = await saveZone(db, zone, zoneId);
      await enqueueSlotSync(db, zone.locationId);
      return { id };
    }),
});

export const archiveZoneAction = defineAction({
  name: "bookings.zones.archive",
  ...common,
  input: z.object({ id }),
  handler: ({ id: zoneId }, { db }) =>
    asAction(async () => {
      const zone = await archiveZone(db, zoneId);
      await enqueueSlotSync(db, zone.locationId);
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
    asAction(async () => {
      const saved = await saveSlotTemplate(db, zoneId, template, templateId);
      await enqueueSlotSync(db, saved.zone.locationId);
      return { id: saved.id };
    }),
});

export const archiveSlotTemplateAction = defineAction({
  name: "bookings.templates.archive",
  ...common,
  input: z.object({ zoneId: id, id }),
  handler: ({ zoneId, id: templateId }, { db }) =>
    asAction(async () => {
      const zone = await archiveSlotTemplate(db, zoneId, templateId);
      await enqueueSlotSync(db, zone.locationId);
    }),
});

export const reorderSlotTemplatesAction = defineAction({
  name: "bookings.templates.reorder",
  ...common,
  input: z.object({ zoneId: id, ids: z.array(id).max(20) }),
  handler: ({ zoneId, ids }, { db }) =>
    asAction(async () => {
      const zone = await reorderSlotTemplates(db, zoneId, ids);
      await enqueueSlotSync(db, zone.locationId);
    }),
});
