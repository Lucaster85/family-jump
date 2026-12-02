"use server";

import { z } from "zod";
import { publishedAcceptanceVersions, recordSignature } from "@/core/consents";
import {
  CHILD_RELATIONSHIPS,
  accountOf,
  addParticipantTo,
  archiveBillingProfile,
  billingProfileInputSchema,
  childInputSchema,
  createCustomer,
  customerInputSchema,
  findMyCustomer,
  participantInputSchema,
  saveBillingProfile,
  setSelfJumper,
  todayInArgentina,
  unlinkParticipant,
  updateCustomer,
  updateParticipant,
} from "@/core/customers";
import type { DbExecutor } from "@/core/db/client";
import { defineAction } from "@/modules/_shared/action";
import { ActionError } from "@/modules/_shared/errors";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { asAction } from "../errors";

/**
 * Acciones del portal del cliente (plan de la etapa 2, paso C5). Autorizan **por pertenencia**: cada
 * una resuelve PRIMERO la ficha de la cuenta de la sesión y solo toca lo de esa ficha. Un identificador
 * de otra familia responde igual que uno que no existe.
 */

const access = { kind: "customer" } as const;
const rateLimit = { limit: 60, windowSeconds: 10 * 60 };
const id = z.string().length(26);

/** La ficha de la cuenta de la sesión, o error si todavía no la completó. */
async function mine(db: DbExecutor, userId: string | null) {
  const customer = userId ? await findMyCustomer(db, userId) : null;
  if (!customer) throw new ActionError("profile_incomplete", "Primero completá tus datos.");
  return customer;
}

/** En el portal, documento y teléfono son obligatorios (los usa recepción para encontrarte). */
const portalCustomerSchema = customerInputSchema(todayInArgentina).superRefine((value, ctx) => {
  if (!value.documentNumber)
    ctx.addIssue({ code: "custom", path: ["documentNumber"], message: "Falta tu documento" });
  if (!value.phone) ctx.addIssue({ code: "custom", path: ["phone"], message: "Falta tu teléfono" });
});

/**
 * Primera entrada: crea la ficha de la cuenta (con el email de la cuenta) y guarda la aceptación de los
 * términos y la privacidad publicados. Si la cuenta ya tiene ficha, no hace nada.
 */
export const completeProfileAction = defineAction({
  name: "portal.completeProfile",
  access,
  rateLimit,
  transactional: true,
  idempotent: true,
  input: z.object({
    customer: portalCustomerSchema,
    selfJumper: z.boolean().default(false),
    acceptLegal: z.boolean().default(false),
  }),
  handler: ({ customer, selfJumper, acceptLegal }, { db, actorId, clientIp }) =>
    asAction(async () => {
      const userId = actorId!;
      const existing = await findMyCustomer(db, userId);
      if (existing) return { id: existing.id, created: false };
      const account = await accountOf(db, userId);
      if (!account) throw new ActionError("unauthorized", "Volvé a ingresar.");
      const runtime = getActionRuntime();
      const consentsOn = await runtime.getAuthContext(null).isModuleEnabled("consents");
      const toAccept = consentsOn ? await publishedAcceptanceVersions(db) : [];
      if (toAccept.length > 0 && !acceptLegal)
        throw new ActionError(
          "legal_required",
          "Para seguir, aceptá los términos y la política de privacidad.",
        );
      const { id: customerId } = await createCustomer(db, {
        customer: { ...customer, email: account.email },
        selfJumper,
        children: [],
        source: "web",
        userId,
      });
      const userAgent = (await runtime.getUserAgent?.()) ?? "";
      for (const version of toAccept)
        await recordSignature(db, {
          customerId,
          versionId: version.versionId,
          participantIds: [],
          channel: "web",
          imagePng: null,
          ip: clientIp,
          userAgent,
        });
      return { id: customerId, created: true };
    }),
});

/** Mis datos. El email es el de la cuenta: no se cambia acá. */
export const updateMyProfileAction = defineAction({
  name: "portal.updateProfile",
  access,
  rateLimit,
  transactional: true,
  input: z.object({ customer: portalCustomerSchema }),
  handler: ({ customer }, { db, actorId }) =>
    asAction(async () => {
      const me = await mine(db, actorId);
      await updateCustomer(db, me.id, { ...customer, email: me.email ?? "" });
    }),
});

export const addMyParticipantAction = defineAction({
  name: "portal.addParticipant",
  access,
  rateLimit,
  transactional: true,
  input: z.object({ child: childInputSchema(todayInArgentina) }),
  handler: ({ child }, { db, actorId }) =>
    asAction(async () => {
      const me = await mine(db, actorId);
      return { id: await addParticipantTo(db, me.id, child.participant, child.relationship) };
    }),
});

export const updateMyParticipantAction = defineAction({
  name: "portal.updateParticipant",
  access,
  rateLimit,
  transactional: true,
  input: z.object({
    participantId: id,
    participant: participantInputSchema(todayInArgentina),
    relationship: z.enum(CHILD_RELATIONSHIPS).optional(),
  }),
  handler: ({ participantId, participant, relationship }, { db, actorId }) =>
    asAction(async () => {
      const me = await mine(db, actorId);
      await updateParticipant(db, me.id, participantId, participant, relationship);
    }),
});

export const unlinkMyParticipantAction = defineAction({
  name: "portal.unlinkParticipant",
  access,
  rateLimit,
  transactional: true,
  input: z.object({ participantId: id }),
  handler: ({ participantId }, { db, actorId }) =>
    asAction(async () => {
      const me = await mine(db, actorId);
      return unlinkParticipant(db, me.id, participantId);
    }),
});

export const setMySelfJumperAction = defineAction({
  name: "portal.setSelfJumper",
  access,
  rateLimit,
  transactional: true,
  input: z.object({ jumps: z.boolean() }),
  handler: ({ jumps }, { db, actorId }) =>
    asAction(async () => {
      const me = await mine(db, actorId);
      return { participantId: await setSelfJumper(db, me.id, jumps) };
    }),
});

export const saveMyBillingProfileAction = defineAction({
  name: "portal.saveBilling",
  access,
  rateLimit,
  transactional: true,
  input: z.object({ id: id.optional(), profile: billingProfileInputSchema }),
  handler: ({ id: profileId, profile }, { db, actorId }) =>
    asAction(async () => {
      const me = await mine(db, actorId);
      return { id: await saveBillingProfile(db, { customerId: me.id }, profile, profileId) };
    }),
});

export const archiveMyBillingProfileAction = defineAction({
  name: "portal.archiveBilling",
  access,
  rateLimit,
  transactional: true,
  input: z.object({ id }),
  handler: ({ id: profileId }, { db, actorId }) =>
    asAction(async () => {
      const me = await mine(db, actorId);
      await archiveBillingProfile(db, { customerId: me.id }, profileId);
    }),
});
