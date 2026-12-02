"use server";

import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { auditActorOf } from "@/core/audit";
import { mergeCustomers, mergeParticipants } from "@/core/customers";
import type { Transaction } from "@/core/db/client";
import {
  billingProfiles,
  consentSignatures,
  customerParticipants,
  customers,
} from "@/core/db/schema";
import { defineAction } from "@/modules/_shared/action";
import { ActionError } from "@/modules/_shared/errors";
import { asAction } from "../errors";

/**
 * Unir fichas duplicadas y chicos repetidos (plan de la etapa 2, paso C8). Ver la comparación con
 * `customers.view`; unir con `customers.merge`, solo con ingreso personal (sin PIN).
 */

const id = z.string().length(26);

/** Las dos fichas lado a lado y qué se mueve, para decidir cuál queda. */
export const mergePreviewAction = defineAction({
  name: "customers.mergePreview",
  access: { kind: "staff", permission: "customers.view" },
  input: z.object({ a: id, b: id }),
  handler: async ({ a, b }, { db }) => {
    if (a === b) throw new ActionError("same_customer", "Elegí dos fichas distintas.");
    const rows = await db
      .select({
        id: customers.id,
        firstName: customers.firstName,
        lastName: customers.lastName,
        documentNumber: customers.documentNumber,
        phone: customers.phone,
        email: customers.email,
        hasAccount: sql<number>`${customers.userId} is not null`,
        createdAt: customers.createdAt,
        children: sql<number>`(select count(*) from ${customerParticipants} cp where cp.customer_id = customers.id)`,
        signatures: sql<number>`(select count(*) from ${consentSignatures} s where s.customer_id = customers.id)`,
        billing: sql<number>`(select count(*) from ${billingProfiles} bp where bp.customer_id = customers.id and bp.archived_at is null)`,
      })
      .from(customers)
      .where(
        and(
          inArray(customers.id, [a, b]),
          isNull(customers.mergedIntoId),
          isNull(customers.archivedAt),
        ),
      );
    if (rows.length !== 2)
      throw new ActionError("customer_not_found", "Alguna de las fichas ya no existe.");
    const cards = rows.map((row) => ({
      ...row,
      hasAccount: Boolean(Number(row.hasAccount)),
      children: Number(row.children),
      signatures: Number(row.signatures),
      billing: Number(row.billing),
      createdAt: row.createdAt.toISOString(),
    }));
    // Por defecto queda la que tiene cuenta web o, si ninguna, la más antigua.
    const suggested =
      cards.find((card) => card.hasAccount) ??
      [...cards].sort((x, y) => x.createdAt.localeCompare(y.createdAt))[0];
    return {
      cards,
      suggestedSurvivorId: suggested.id,
      blocked: cards.every((card) => card.hasAccount)
        ? "Las dos fichas tienen cuenta web: no se pueden unir."
        : null,
    };
  },
});

export const mergeCustomersAction = defineAction({
  name: "customers.merge",
  access: { kind: "staff", permission: "customers.merge" },
  transactional: true,
  idempotent: true,
  input: z.object({ survivorId: id, discardedId: id }),
  handler: ({ survivorId, discardedId }, { db, staff }) =>
    asAction(() =>
      mergeCustomers(db as Transaction, { survivorId, discardedId, actor: auditActorOf(staff!) }),
    ),
});

/** Une dos chicos repetidos de la familia del cliente indicado. */
export const mergeParticipantsAction = defineAction({
  name: "customers.mergeParticipants",
  access: { kind: "staff", permission: "customers.merge" },
  transactional: true,
  idempotent: true,
  input: z.object({ customerId: id, survivorId: id, discardedId: id }),
  handler: ({ customerId, survivorId, discardedId }, { db, staff }) =>
    asAction(async () => {
      const links = await db
        .select({ participantId: customerParticipants.participantId })
        .from(customerParticipants)
        .where(
          and(
            eq(customerParticipants.customerId, customerId),
            inArray(customerParticipants.participantId, [survivorId, discardedId]),
          ),
        );
      if (links.length !== 2)
        throw new ActionError("participant_not_found", "Los dos tienen que ser de esta familia.");
      return mergeParticipants(db as Transaction, {
        survivorId,
        discardedId,
        actor: auditActorOf(staff!),
      });
    }),
});
