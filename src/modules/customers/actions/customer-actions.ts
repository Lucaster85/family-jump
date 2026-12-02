"use server";

import { z } from "zod";
import {
  CHILD_RELATIONSHIPS,
  MARKETING_CHANNELS,
  MAX_CHILDREN_PER_FORM,
  addParticipantTo,
  approveLinkRequest,
  rejectLinkRequest,
  childInputSchema,
  createCustomer,
  customerInputSchema,
  findPossibleDuplicates,
  linkExistingParticipant,
  participantInputSchema,
  recordMarketingChoice,
  requireActiveCustomer,
  searchCustomers,
  searchParticipants,
  setSelfJumper,
  todayInArgentina,
  unlinkParticipant,
  updateCustomer,
  updateParticipant,
} from "@/core/customers";
import { auditActorOf } from "@/core/audit";
import type { Transaction } from "@/core/db/client";
import { getSetting } from "@/core/settings";
import { defineAction } from "@/modules/_shared/action";
import { asAction } from "../errors";

/**
 * Acciones de clientes del sistema interno (plan de la etapa 2, paso C1). Ver con `customers.view`,
 * cargar y editar con `customers.edit`; las dos se pueden usar en un puesto con PIN (recepción).
 */

const view = { kind: "staff", permission: "customers.view" } as const;
const edit = { kind: "staff", permission: "customers.edit" } as const;
const id = z.string().length(26);
const query = z.string().trim().max(100);

/** Busca clientes para un selector: nombre y un dato para reconocerlo. Nunca las notas. */
export const searchCustomersAction = defineAction({
  name: "customers.search",
  access: view,
  input: z.object({ query, limit: z.number().int().min(1).max(50).default(20) }),
  handler: async ({ query: text, limit }, { db }) => {
    const rows = await searchCustomers(db, text, limit);
    return rows.map((row) => ({
      id: row.id,
      name: `${row.firstName} ${row.lastName}`,
      detail: [row.documentNumber, row.phone].filter(Boolean).join(" · ") || undefined,
    }));
  },
});

/** Fichas que podrían ser la misma persona, para el aviso "¿Es esta persona?" del alta. */
export const findPossibleDuplicatesAction = defineAction({
  name: "customers.findDuplicates",
  access: view,
  input: z.object({
    documentNumber: z.string().trim().max(30).optional(),
    email: z.string().trim().max(190).optional(),
    phone: z.string().trim().max(40).optional(),
    excludeId: id.optional(),
  }),
  handler: (input, { db }) => findPossibleDuplicates(db, input),
});

/** Carga una familia en un solo envío: responsable, "También salta" y sus chicos. */
export const createCustomerAction = defineAction({
  name: "customers.create",
  access: edit,
  transactional: true,
  idempotent: true,
  input: z.object({
    customer: customerInputSchema(todayInArgentina),
    selfJumper: z.boolean().default(false),
    children: z.array(childInputSchema(todayInArgentina)).max(MAX_CHILDREN_PER_FORM).default([]),
  }),
  handler: (input, { db }) =>
    asAction(async () => {
      const { id: customerId } = await createCustomer(db, { ...input, source: "reception" });
      return { id: customerId };
    }),
});

export const updateCustomerAction = defineAction({
  name: "customers.update",
  access: edit,
  transactional: true,
  input: z.object({ id, customer: customerInputSchema(todayInArgentina) }),
  handler: ({ id: customerId, customer }, { db }) =>
    asAction(() => updateCustomer(db, customerId, customer)),
});

export const addParticipantAction = defineAction({
  name: "customers.addParticipant",
  access: edit,
  transactional: true,
  input: z.object({ customerId: id, child: childInputSchema(todayInArgentina) }),
  handler: ({ customerId, child }, { db }) =>
    asAction(async () => {
      await requireActiveCustomer(db, customerId);
      return { id: await addParticipantTo(db, customerId, child.participant, child.relationship) };
    }),
});

export const updateParticipantAction = defineAction({
  name: "customers.updateParticipant",
  access: edit,
  transactional: true,
  input: z.object({
    customerId: id,
    participantId: id,
    participant: participantInputSchema(todayInArgentina),
    relationship: z.enum(CHILD_RELATIONSHIPS).optional(),
  }),
  handler: ({ customerId, participantId, participant, relationship }, { db }) =>
    asAction(() => updateParticipant(db, customerId, participantId, participant, relationship)),
});

/** Busca participantes por nombre (para sumar a un chico que ya está en otra familia). */
export const searchParticipantsAction = defineAction({
  name: "customers.searchParticipants",
  access: view,
  input: z.object({ query, limit: z.number().int().min(1).max(50).default(20) }),
  handler: async ({ query: text, limit }, { db }) => {
    const rows = await searchParticipants(db, text, limit);
    return rows.map((row) => ({
      id: row.id,
      name: `${row.firstName} ${row.lastName}`,
      detail:
        [
          row.birthDate ? `Nació el ${row.birthDate.split("-").reverse().join("/")}` : null,
          row.responsible ? `con ${row.responsible}` : null,
        ]
          .filter(Boolean)
          .join(" · ") || undefined,
    }));
  },
});

/** Suma a la familia un chico que ya está cargado en otra (el segundo responsable). */
export const linkExistingParticipantAction = defineAction({
  name: "customers.linkParticipant",
  access: edit,
  transactional: true,
  input: z.object({
    customerId: id,
    participantId: id,
    relationship: z.enum(CHILD_RELATIONSHIPS).default("parent"),
  }),
  handler: ({ customerId, participantId, relationship }, { db }) =>
    asAction(() => linkExistingParticipant(db, customerId, participantId, relationship)),
});

/** Saca a alguien de la familia; si queda sin responsables, se archiva (no se borra). */
export const unlinkParticipantAction = defineAction({
  name: "customers.unlinkParticipant",
  access: edit,
  transactional: true,
  input: z.object({ customerId: id, participantId: id }),
  handler: ({ customerId, participantId }, { db }) =>
    asAction(async () => {
      await requireActiveCustomer(db, customerId);
      return unlinkParticipant(db, customerId, participantId);
    }),
});

/** "También salta": prende o apaga el participante del mismo adulto. */
export const setSelfJumperAction = defineAction({
  name: "customers.setSelfJumper",
  access: edit,
  transactional: true,
  input: z.object({ customerId: id, jumps: z.boolean() }),
  handler: ({ customerId, jumps }, { db }) =>
    asAction(async () => ({ participantId: await setSelfJumper(db, customerId, jumps) })),
});

/** Comunicaciones de un cliente, cargadas en recepción (queda registrado quién y cuándo). */
export const setMarketingChoiceAction = defineAction({
  name: "customers.setMarketing",
  access: edit,
  transactional: true,
  input: z.object({ customerId: id, channel: z.enum(MARKETING_CHANNELS), optIn: z.boolean() }),
  handler: ({ customerId, channel, optIn }, { db }) =>
    asAction(async () => {
      await requireActiveCustomer(db, customerId);
      const businessName = (await getSetting("business.identity")).name;
      return {
        changed: await recordMarketingChoice(db, {
          customerId,
          channel,
          optIn,
          source: "reception",
          businessName,
        }),
      };
    }),
});

/**
 * Recepción aprueba un pedido de vínculo: la persona mostró su documento. **Siempre pide el PIN** de
 * quien aprueba (queda a su nombre); solo se puede en un puesto del local.
 */
export const approveLinkRequestAction = defineAction({
  name: "customers.approveLink",
  access: { kind: "staff", permission: "customers.link_approve" },
  approval: { mode: "always", permission: "customers.link_approve" },
  transactional: true,
  input: z.object({ requestId: id }),
  handler: ({ requestId }, { db, staff }) =>
    asAction(() =>
      approveLinkRequest(db as Transaction, {
        requestId,
        actor: auditActorOf(staff!),
        approvedBy: staff!.actorId,
      }),
    ),
});

export const rejectLinkRequestAction = defineAction({
  name: "customers.rejectLink",
  access: { kind: "staff", permission: "customers.link_approve" },
  transactional: true,
  input: z.object({ requestId: id }),
  handler: ({ requestId }, { db, staff }) =>
    asAction(() =>
      rejectLinkRequest(db as Transaction, {
        requestId,
        actor: auditActorOf(staff!),
        rejectedBy: staff!.actorId,
      }),
    ),
});
