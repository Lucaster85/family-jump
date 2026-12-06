"use server";

import { z } from "zod";
import { coverageBadge } from "@/core/consents/coverage-text";
import { coverageFor } from "@/core/consents/signatures";
import { loadFamily } from "@/core/customers/detail";
import {
  BookingError,
  ageWarnings,
  createBooking,
  familyMembers,
  getDayAvailability,
  loadBookables,
  locationTimeZone,
  requireBookingForUpdate,
  resolveLineNeeds,
  updateBookingNotes,
  updateBookingParticipants,
} from "@/core/bookings";
import { businessDate, isValidDateOnly, localTime, nowUtc } from "@/core/dates";
import { businessTimeZone } from "@/core/hours";
import { formatMoney } from "@/core/money";
import { applyManualDiscounts, DiscountError, manualDiscountSchema } from "@/core/sales/discounts";
import type { DbExecutor } from "@/core/db/client";
import { newId } from "@/core/ids";
import { subMoney, toDbMoney } from "@/core/money";
import { defineAction } from "@/modules/_shared/action";
import { quoteCart } from "@/modules/catalog/pricing";
import { auditDiscounts, discountLimit } from "../discount-helpers";
import { asAction } from "../errors";
import { bookingLinesSchema, instantSchema, PRICE_SOURCE_LABELS } from "../schemas";

/**
 * Carga rápida en recepción (plan de la etapa 4, paso RS6). `bookings.create` (permitida en un puesto con
 * PIN), de una sede donde trabaja quien opera. El precio sale de `quoteCart` en el servidor.
 */

const id = z.string().length(26);
const create = (input: { locationId: string }) => input.locationId;
const access = { kind: "staff", permission: "bookings.create", locationId: create } as const;
const discountsSchema = z.array(manualDiscountSchema).max(10).default([]);

/**
 * El cálculo de una carga con sus descuentos manuales: el precio de `quoteCart` y el reparto de
 * `applyManualDiscounts`, todo en el servidor. Devuelve el porcentaje efectivo de cada descuento.
 */
async function quoteWithDiscounts(
  db: DbExecutor,
  input: {
    locationId: string;
    startsAt: string;
    lines: z.infer<typeof bookingLinesSchema>;
    discounts: z.infer<typeof discountsSchema>;
  },
) {
  const quote = await quoteCart(db, {
    lines: input.lines.map((line) => ({ ...line, useAt: new Date(input.startsAt) })),
    locationId: input.locationId,
    purchasedAt: nowUtc(),
    channel: "pos",
  });
  try {
    const applied = applyManualDiscounts({
      lines: quote.lines,
      discounts: input.discounts,
      authorizedBy: null,
      newGroupId: newId,
    });
    return { quote, applied };
  } catch (error) {
    if (error instanceof DiscountError) throw new BookingError(error.code, error.message);
    throw error;
  }
}

/** El mayor porcentaje efectivo de los descuentos pedidos (lo compara el tope del operador). */
const maxPercent = (percents: number[]) => Math.max(0, ...percents);

/** Las horas de un día para las líneas elegidas, en el canal del local. */
export const getReceptionAvailabilityAction = defineAction({
  name: "bookings.reception.availability",
  access,
  input: z.object({
    locationId: id,
    date: z.string().refine(isValidDateOnly, "La fecha no es válida"),
    lines: bookingLinesSchema,
  }),
  handler: ({ locationId, date, lines }, { db }) =>
    asAction(async () => {
      const timeZone = await locationTimeZone(db, locationId);
      const { hours } = await getDayAvailability(db, {
        locationId,
        date,
        lines,
        channel: "reception",
      });
      return hours.map((hour) => ({
        value: hour.startsAt.toISOString(),
        time: localTime(hour.startsAt, timeZone),
        status: hour.status,
        sellable: hour.sellable,
        free: hour.free,
        note: hour.reason ?? (hour.free <= 10 ? `Quedan ${hour.free}` : null),
      }));
    }),
});

/** El resumen del servidor: líneas, de dónde sale cada precio, promociones, total y avisos de edad. */
export const quoteReceptionBookingAction = defineAction({
  name: "bookings.reception.quote",
  access,
  rateLimit: { limit: 60, windowSeconds: 60 },
  input: z.object({
    locationId: id,
    startsAt: instantSchema,
    lines: bookingLinesSchema,
    customerId: id.nullable(),
    participantIds: z.array(id).max(100).default([]),
    discounts: discountsSchema,
  }),
  handler: (input, { db, session }) =>
    asAction(async () => {
      const catalog = await loadBookables(
        db,
        input.lines.map((l) => l.productId),
      );
      const needs = resolveLineNeeds(input.lines, catalog, "reception");
      const { quote, applied } = await quoteWithDiscounts(db, input);
      const limit = await discountLimit(session);
      const children = await familyMembers(db, input.customerId, input.participantIds);
      const timeZone = await locationTimeZone(db, input.locationId);
      return {
        lines: quote.lines.map((line, index) => ({
          name: line.productName,
          variantName: line.variantName,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          priceSource:
            line.priceSource === "rule" && line.ruleName
              ? `Regla «${line.ruleName}»`
              : PRICE_SOURCE_LABELS[line.priceSource],
          discounts: [
            ...line.discounts.map((d) => ({ label: d.label, amount: d.amount })),
            ...applied.manual
              .filter((m) => m.lineIndex === index)
              .map((m) => ({ label: m.label, amount: m.amount })),
          ],
          total: applied.lineTotals[index],
        })),
        listTotal: quote.listTotal,
        discountTotal: toDbMoney(subMoney(quote.listTotal, applied.total)),
        total: applied.total,
        effectivePercents: applied.effectivePercents,
        /** El operador no alcanza: hace falta el PIN de alguien con un tope mayor. */
        needsAuthorization: maxPercent(applied.effectivePercents) > limit + 1e-9,
        persons: needs.reduce((sum, need) => sum + need.persons, 0),
        ageWarnings: ageWarnings(needs, children, businessDate(new Date(input.startsAt), timeZone)),
      };
    }),
});

/** La familia del responsable con el estado del consentimiento de cada uno (sin notas ni datos de salud). */
export const getBookingFamilyAction = defineAction({
  name: "bookings.reception.family",
  access: { kind: "staff", permission: "bookings.create" },
  input: z.object({ customerId: id }),
  handler: ({ customerId }, { db }) =>
    asAction(async () => {
      const timeZone = await businessTimeZone(db);
      const family = await loadFamily(db, customerId, businessDate(nowUtc(), timeZone));
      const coverage = await coverageFor(
        db,
        family.map((m) => m.participantId),
      );
      return family.map((member) => ({
        id: member.participantId,
        name: `${member.firstName} ${member.lastName}`,
        firstName: member.firstName,
        age: member.age,
        consent: coverage[member.participantId]
          ? coverageBadge(coverage[member.participantId], timeZone)
          : null,
      }));
    }),
});

/** Confirma una reserva de recepción (o por teléfono): queda confirmada con su venta "a cobrar en el local". */
export const createReceptionBookingAction = defineAction({
  name: "bookings.reception.create",
  access,
  transactional: true,
  idempotent: true,
  // RS7: un descuento por encima del tope del operador pide el PIN de alguien con un tope mayor.
  valueApproval: {
    permission: "bookings.discount",
    requiredValue: (input, { db }) =>
      asAction(async () =>
        input.discounts.length
          ? maxPercent((await quoteWithDiscounts(db, input)).applied.effectivePercents)
          : 0,
      ),
  },
  input: z.object({
    locationId: id,
    channel: z.enum(["reception", "phone"]).default("reception"),
    customerId: id.nullable(),
    startsAt: instantSchema,
    lines: bookingLinesSchema,
    participantIds: z.array(id).max(100).default([]),
    notes: z.string().trim().max(500).nullable().default(null),
    discounts: discountsSchema,
  }),
  handler: (input, { db, staff, approval }) =>
    asAction(async () => {
      const authorizedBy = approval?.approverStaffMemberId ?? staff?.staffMemberId ?? null;
      const created = await createBooking(
        db,
        {
          locationId: input.locationId,
          channel: input.channel,
          customerId: input.customerId,
          startsAt: new Date(input.startsAt),
          lines: input.lines,
          participantIds: input.participantIds,
          notes: input.notes || null,
          discounts: input.discounts,
          authorizedBy,
        },
        { quoteCart },
      );
      if (input.discounts.length) {
        const { applied } = await quoteWithDiscounts(db, input);
        await auditDiscounts(db, {
          staff,
          approverId: approval?.approverStaffMemberId ?? null,
          bookingId: created.id,
          code: created.code,
          discounts: input.discounts,
          percents: applied.effectivePercents,
          amounts: applied.amounts,
        });
      }
      return {
        code: created.code,
        total: created.total,
        balanceLabel: `A cobrar ${formatMoney(created.total)} en el local`,
        ageWarnings: created.ageWarnings,
      };
    }),
});

const locationsOf = (session: { isSuperadmin: boolean; locationIds: readonly string[] } | null) =>
  session?.isSuperadmin ? null : (session?.locationIds ?? []);

export const updateBookingParticipantsAction = defineAction({
  name: "bookings.participants.update",
  access: { kind: "staff", permission: "bookings.create" },
  transactional: true,
  input: z.object({ code: z.string().trim().min(1).max(10), participantIds: z.array(id).max(100) }),
  handler: ({ code, participantIds }, { db, session }) =>
    asAction(async () => {
      const booking = await requireBookingForUpdate(db, code, locationsOf(session));
      await updateBookingParticipants(db, booking, participantIds);
    }),
});

export const updateBookingNotesAction = defineAction({
  name: "bookings.notes.update",
  access: { kind: "staff", permission: "bookings.create" },
  transactional: true,
  input: z.object({ code: z.string().trim().min(1).max(10), notes: z.string().trim().max(500) }),
  handler: ({ code, notes }, { db, session }) =>
    asAction(async () => {
      const booking = await requireBookingForUpdate(db, code, locationsOf(session));
      await updateBookingNotes(db, booking, notes || null);
    }),
});
