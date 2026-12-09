"use server";

import { z } from "zod";
import {
  assertDiscountFits,
  BookingError,
  discountPlan,
  quoteBooking,
  requireBookingForUpdate,
  setBookingDiscount,
} from "@/core/bookings";
import { applyManualDiscounts, DiscountError, manualDiscountSchema } from "@/core/sales/discounts";
import type { DbExecutor } from "@/core/db/client";
import { newId } from "@/core/ids";
import { defineAction } from "@/modules/_shared/action";
import { quoteCart } from "@/modules/catalog/pricing";
import { asAction } from "../errors";
import { auditDiscounts, discountLimit } from "../discount-helpers";

/**
 * Un descuento en una reserva ya cargada (plan de la etapa 4, paso RS7): solo confirmada y, si ya tiene
 * cobros, **hasta lo que falta cobrar**;
 * se recalcula con `quoteCart` y pasa por `rebillBooking` (nota de crédito de la venta vigente y venta
 * nueva). `bookings.discount` con su tope; por encima, autoriza con su PIN alguien con un tope mayor.
 */

const code = z.string().trim().min(1).max(10);
type Session = { isSuperadmin: boolean; locationIds: readonly string[] } | null;
const locationsOf = (session: Session) =>
  session?.isSuperadmin ? null : (session?.locationIds ?? []);

/** Lo que quedaría: el total antes y después, y el porcentaje efectivo del descuento nuevo. */
async function previewOf(
  db: DbExecutor,
  bookingCode: string,
  discount: z.infer<typeof manualDiscountSchema>,
  session: Session,
) {
  const booking = await requireBookingForUpdate(db, bookingCode, locationsOf(session));
  const plan = await discountPlan(db, booking, discount);
  const before = await quoteBooking(db, booking, {
    lines: plan.lines,
    startsAt: booking.startsAt,
    discounts: plan.discounts.slice(0, -1),
    authorizedBy: null,
    quoteCart,
  });
  let applied;
  try {
    applied = applyManualDiscounts({
      lines: before.quote.lines,
      discounts: plan.discounts,
      authorizedBy: null,
      newGroupId: newId,
    });
  } catch (error) {
    if (error instanceof DiscountError) throw new BookingError(error.code, error.message);
    throw error;
  }
  await assertDiscountFits(db, booking.id, applied.total);
  return {
    booking,
    listTotal: before.quote.listTotal,
    before: before.total,
    after: applied.total,
    percent: applied.effectivePercents.at(-1) ?? 0,
    amount: applied.amounts.at(-1) ?? "0.00",
  };
}

export const previewBookingDiscountAction = defineAction({
  name: "bookings.discount.preview",
  access: { kind: "staff", permission: "bookings.view" },
  input: z.object({ code, discount: manualDiscountSchema }),
  handler: ({ code: bookingCode, discount }, { db, session }) =>
    asAction(async () => {
      const preview = await previewOf(db, bookingCode, discount, session);
      const limit = await discountLimit(session);
      return {
        listTotal: preview.listTotal,
        before: preview.before,
        after: preview.after,
        percent: preview.percent,
        needsAuthorization: preview.percent > limit + 1e-9,
      };
    }),
});

export const setBookingDiscountAction = defineAction({
  name: "bookings.discount.set",
  access: { kind: "staff", permission: "bookings.discount" },
  transactional: true,
  idempotent: true,
  valueApproval: {
    permission: "bookings.discount",
    requiredValue: ({ code: bookingCode, discount }, { db }) =>
      // La sede se controla en la acción; acá solo se calcula el porcentaje.
      asAction(
        async () =>
          (await previewOf(db, bookingCode, discount, { isSuperadmin: true, locationIds: [] }))
            .percent,
      ),
  },
  input: z.object({ code, discount: manualDiscountSchema }),
  handler: ({ code: bookingCode, discount }, { db, session, staff, approval }) =>
    asAction(async () => {
      const preview = await previewOf(db, bookingCode, discount, session);
      const authorizedBy = approval?.approverStaffMemberId ?? staff?.staffMemberId ?? null;
      const result = await setBookingDiscount(db, preview.booking, {
        discount,
        authorizedBy,
        quoteCart,
      });
      await auditDiscounts(db, {
        staff,
        approverId: approval?.approverStaffMemberId ?? null,
        bookingId: preview.booking.id,
        code: preview.booking.code,
        discounts: [discount],
        percents: [preview.percent],
        amounts: [preview.amount],
      });
      return { total: result.total, saleNumber: result.sale.number };
    }),
});
