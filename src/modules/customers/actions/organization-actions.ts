"use server";

import { z } from "zod";
import {
  archiveBillingProfile,
  archiveOrganization,
  billingProfileInputSchema,
  createOrganization,
  organizationInputSchema,
  saveBillingProfile,
  setDefaultBillingProfile,
  updateOrganization,
  type BillingOwner,
} from "@/core/customers";
import { defineAction } from "@/modules/_shared/action";
import { ActionError, MESSAGES } from "@/modules/_shared/errors";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { asAction } from "../errors";

/**
 * Instituciones (módulo "Grupos y contingentes") y datos de facturación (núcleo) — paso C2. Los edita
 * quien edita clientes (`customers.edit`).
 */

const edit = { kind: "staff", permission: "customers.edit" } as const;
const id = z.string().length(26);
/** De quién son los datos de facturación: un cliente o una institución, nunca los dos. */
/** Los datos de facturación de una institución solo existen con su módulo prendido. */
async function ensureModule(target: BillingOwner) {
  if (!("organizationId" in target)) return;
  if (!(await getActionRuntime().getAuthContext(null).isModuleEnabled("groups")))
    throw new ActionError("unauthorized", MESSAGES.unauthorized);
}

const owner = z.union([
  z.object({ customerId: id }).strict(),
  z.object({ organizationId: id }).strict(),
]);

export const createOrganizationAction = defineAction({
  name: "organizations.create",
  access: edit,
  module: "groups",
  transactional: true,
  input: z.object({ organization: organizationInputSchema }),
  handler: ({ organization }, { db }) =>
    asAction(async () => ({ id: await createOrganization(db, organization) })),
});

export const updateOrganizationAction = defineAction({
  name: "organizations.update",
  access: edit,
  module: "groups",
  transactional: true,
  input: z.object({ id, organization: organizationInputSchema }),
  handler: ({ id: organizationId, organization }, { db }) =>
    asAction(() => updateOrganization(db, organizationId, organization)),
});

export const archiveOrganizationAction = defineAction({
  name: "organizations.archive",
  access: edit,
  module: "groups",
  transactional: true,
  input: z.object({ id }),
  handler: ({ id: organizationId }, { db }) =>
    asAction(() => archiveOrganization(db, organizationId)),
});

export const saveBillingProfileAction = defineAction({
  name: "billing.save",
  access: edit,
  transactional: true,
  input: z.object({ owner, id: id.optional(), profile: billingProfileInputSchema }),
  handler: ({ owner: target, id: profileId, profile }, { db }) =>
    asAction(async () => {
      await ensureModule(target);
      return { id: await saveBillingProfile(db, target, profile, profileId) };
    }),
});

export const setDefaultBillingProfileAction = defineAction({
  name: "billing.setDefault",
  access: edit,
  transactional: true,
  input: z.object({ owner, id }),
  handler: ({ owner: target, id: profileId }, { db }) =>
    asAction(async () => {
      await ensureModule(target);
      await setDefaultBillingProfile(db, target, profileId);
    }),
});

export const archiveBillingProfileAction = defineAction({
  name: "billing.archive",
  access: edit,
  transactional: true,
  input: z.object({ owner, id }),
  handler: ({ owner: target, id: profileId }, { db }) =>
    asAction(async () => {
      await ensureModule(target);
      await archiveBillingProfile(db, target, profileId);
    }),
});
