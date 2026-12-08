"use server";

import { z } from "zod";
import { audit, auditActorOf } from "@/core/audit";
import {
  cancelBooking,
  priceDifference,
  reprogramBooking,
  reprogramOptions,
  requireBookingForUpdate,
} from "@/core/bookings";
import { isValidDateOnly } from "@/core/dates";
import { formatMoney } from "@/core/money";
import { defineAction } from "@/modules/_shared/action";
import { quoteCart } from "@/modules/catalog/pricing";
import { asAction } from "../errors";
import { instantSchema } from "../schemas";

/**
 * Cancelar y reprogramar desde el sistema interno (plan de la etapa 4, paso RS10). `bookings.cancel` (con
 * PIN en un puesto), de una sede propia, transaccionales, idempotentes y con auditoría.
 */

const access = { kind: "staff", permission: "bookings.cancel" } as const;
const code = z.string().trim().min(1).max(10);
const date = z.string().refine(isValidDateOnly, "La fecha no es válida");
type Session = { isSuperadmin: boolean; locationIds: readonly string[] } | null;
const locationsOf = (session: Session) =>
  session?.isSuperadmin ? null : (session?.locationIds ?? []);

export const cancelBookingAction = defineAction({
  name: "bookings.cancel",
  access,
  transactional: true,
  idempotent: true,
  input: z.object({
    code,
    reason: z.string().trim().min(1, "Falta el motivo").max(200),
  }),
  handler: ({ code: bookingCode, reason }, { db, session, staff }) =>
    asAction(async () => {
      const booking = await requireBookingForUpdate(db, bookingCode, locationsOf(session));
      const result = await cancelBooking(db, booking, { reason });
      await audit(db as never, {
        actor: auditActorOf(staff!),
        action: "booking.cancelled",
        entityType: "booking",
        entityId: booking.id,
        locationId: booking.locationId,
        reason,
        before: { code: booking.code, status: booking.status },
        after: { status: "cancelled", creditNumber: result.creditNumber },
      });
    }),
});

/** Las horas de un día con la diferencia de precio de cada una ("+$ 2.000", "Mismo precio"). */
export const quoteReprogramAction = defineAction({
  name: "bookings.reprogram.quote",
  access,
  input: z.object({ code, date }),
  handler: ({ code: bookingCode, date: day }, { db, session }) =>
    asAction(async () => {
      const booking = await requireBookingForUpdate(db, bookingCode, locationsOf(session));
      const { currentTotal, options } = await reprogramOptions(db, booking, {
        date: day,
        by: "staff",
        quoteCart,
      });
      return options.map((option) => ({
        value: option.value,
        time: option.time,
        status: option.status,
        sellable: option.sellable,
        note: option.total
          ? priceDifference(currentTotal, option.total, formatMoney)
          : option.reason,
      }));
    }),
});

export const reprogramBookingAction = defineAction({
  name: "bookings.reprogram",
  access,
  transactional: true,
  idempotent: true,
  input: z.object({ code, startsAt: instantSchema }),
  handler: ({ code: bookingCode, startsAt }, { db, session, staff }) =>
    asAction(async () => {
      const booking = await requireBookingForUpdate(db, bookingCode, locationsOf(session));
      const result = await reprogramBooking(db, booking, {
        startsAt: new Date(startsAt),
        by: "staff",
        quoteCart,
      });
      await audit(db as never, {
        actor: auditActorOf(staff!),
        action: "booking.reprogrammed",
        entityType: "booking",
        entityId: booking.id,
        locationId: booking.locationId,
        before: {
          code: booking.code,
          startsAt: booking.startsAt.toISOString(),
          total: result.previousTotal,
        },
        after: { startsAt, total: result.newTotal, rebilled: result.rebilled },
      });
    }),
});
