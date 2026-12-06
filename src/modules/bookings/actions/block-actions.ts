"use server";

import { z } from "zod";
import { audit, auditActorOf } from "@/core/audit";
import {
  getSlotsPreview,
  liftSlotBlock,
  saveSlotBlock,
  slotBlockInputSchema,
} from "@/core/bookings";
import { isValidDateOnly } from "@/core/dates";
import { defineAction } from "@/modules/_shared/action";
import { asAction } from "../errors";

/**
 * Bloqueos de franjas (plan de la etapa 4, paso RS2). `bookings.capacity`, transaccionales y con
 * auditoría: cambian lo que se vende.
 */

const capacity = { kind: "staff", permission: "bookings.capacity" } as const;
const id = z.string().length(26);

export const saveSlotBlockAction = defineAction({
  name: "bookings.blocks.save",
  access: capacity,
  transactional: true,
  input: z.object({ id: id.optional(), block: slotBlockInputSchema }),
  handler: ({ id: blockId, block }, { db, staff, approval }) =>
    asAction(async () => {
      const saved = await saveSlotBlock(db, block, blockId);
      await audit(db as never, {
        actor: auditActorOf(staff!),
        authorizedByStaffMemberId: approval?.approverStaffMemberId ?? null,
        action: blockId ? "slot_block.updated" : "slot_block.created",
        entityType: "slot_block",
        entityId: saved.id,
        locationId: block.locationId,
        before: saved.before ?? undefined,
        after: block,
      });
      return { id: saved.id, warning: saved.warning };
    }),
});

export const liftSlotBlockAction = defineAction({
  name: "bookings.blocks.lift",
  access: capacity,
  transactional: true,
  input: z.object({ id }),
  handler: ({ id: blockId }, { db, staff }) =>
    asAction(async () => {
      const before = await liftSlotBlock(db, blockId);
      await audit(db as never, {
        actor: auditActorOf(staff!),
        action: "slot_block.lifted",
        entityType: "slot_block",
        entityId: blockId,
        locationId: before.locationId,
        before,
      });
    }),
});

/** Consulta de solo lectura: las franjas de una semana de una zona (pantalla de zonas). */
export const getSlotsPreviewAction = defineAction({
  name: "bookings.slots.preview",
  access: { kind: "staff", permission: "bookings.setup" },
  input: z.object({
    zoneId: id,
    date: z.string().refine(isValidDateOnly, "La fecha no es válida"),
  }),
  handler: ({ zoneId, date }, { db }) => asAction(() => getSlotsPreview(db, zoneId, date)),
});
