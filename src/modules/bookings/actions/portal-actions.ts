"use server";

import { z } from "zod";
import { audit } from "@/core/audit";
import {
  BookingError,
  customerReprogramBlocker,
  moneyOf,
  myBooking,
  reprogramBooking,
  reprogramOptions,
  totalAt,
  updateMyBookingParticipants,
} from "@/core/bookings";
import { findMyCustomer } from "@/core/customers/portal";
import { isValidDateOnly, nowUtc } from "@/core/dates";
import type { DbExecutor } from "@/core/db/client";
import { compareMoney, formatMoney, subMoney, toDbMoney } from "@/core/money";
import { getSetting } from "@/core/settings";
import { quoteCart } from "@/modules/catalog/pricing";
import { ActionError } from "@/modules/_shared/errors";
import { defineAction } from "@/modules/_shared/action";
import { asAction } from "../errors";
import { instantSchema } from "../schemas";

/**
 * "Mis reservas" del portal (plan de la etapa 4, paso RS9): **pertenencia** (`14`, 2.1). Cada consulta y
 * cada cambio filtran por el cliente de la sesión; un código ajeno da "No encontramos esa reserva".
 */
export const updateMyBookingParticipantsAction = defineAction({
  name: "bookings.portal.participants",
  access: { kind: "customer" },
  module: "bookings",
  transactional: true,
  input: z.object({
    code: z.string().trim().min(1).max(10),
    participantIds: z.array(z.string().length(26)).max(100),
  }),
  handler: ({ code, participantIds }, { db, actorId }) =>
    asAction(async () => {
      const customer = actorId ? await findMyCustomer(db, actorId) : null;
      if (!customer) throw new ActionError("booking_not_found", "No encontramos esa reserva.");
      await updateMyBookingParticipants(db, customer.id, code, participantIds);
    }),
});

const code = z.string().trim().min(1).max(10);

/** La reserva propia, si el cliente todavía puede cambiarla desde el portal (punto 4 de 2.3). */
async function myReprogrammable(db: DbExecutor, userId: string | null, bookingCode: string) {
  const customer = userId ? await findMyCustomer(db, userId) : null;
  if (!customer) throw new ActionError("booking_not_found", "No encontramos esa reserva.");
  const booking = await myBooking(db, customer.id, bookingCode, true);
  const [money, settings] = await Promise.all([
    moneyOf(db, booking.id),
    getSetting("business.bookings"),
  ]);
  const blocker = customerReprogramBlocker({
    status: booking.status,
    paid: money.paid,
    startsAt: booking.startsAt,
    now: nowUtc(),
    hoursBefore: settings.customerReprogramHoursBefore,
    timesUsed: booking.customerReprogramCount,
    maxTimes: settings.customerReprogramMax,
  });
  if (blocker) throw new BookingError("reprogram_not_allowed", blocker);
  return { booking, money };
}

/** Las horas de un día para cambiar mi reserva: las que suben el precio, deshabilitadas. */
export const quoteMyReprogramAction = defineAction({
  name: "bookings.portal.reprogramQuote",
  access: { kind: "customer" },
  module: "bookings",
  rateLimit: { limit: 60, windowSeconds: 60 },
  input: z.object({ code, date: z.string().refine(isValidDateOnly, "La fecha no es válida") }),
  handler: ({ code: bookingCode, date }, { db, actorId }) =>
    asAction(async () => {
      const { booking } = await myReprogrammable(db, actorId, bookingCode);
      const { currentTotal, options } = await reprogramOptions(db, booking, {
        date,
        by: "customer",
        quoteCart,
      });
      return options.map((option) => {
        const pricier = option.total !== null && compareMoney(option.total, currentTotal) > 0;
        return {
          value: option.value,
          time: option.time,
          status: option.status,
          sellable: option.sellable && !pricier,
          note: pricier
            ? "Cuesta más: pedíselo a recepción"
            : option.sellable
              ? "Sin costo"
              : option.reason?.startsWith("Quedan")
                ? "Completo"
                : option.reason,
        };
      });
    }),
});

/** Cambiar el día u hora de mi reserva: solo si el precio nuevo es igual o menor (sin devolución). */
export const reprogramMyBookingAction = defineAction({
  name: "bookings.portal.reprogram",
  access: { kind: "customer" },
  module: "bookings",
  transactional: true,
  idempotent: true,
  rateLimit: { limit: 20, windowSeconds: 3600 },
  input: z.object({ code, startsAt: instantSchema }),
  handler: ({ code: bookingCode, startsAt }, { db, actorId }) =>
    asAction(async () => {
      const { booking, money } = await myReprogrammable(db, actorId, bookingCode);
      const total = await totalAt(db, booking, new Date(startsAt), quoteCart);
      if (compareMoney(total, money.currentTotal) > 0)
        throw new BookingError(
          "reprogram_pricier",
          `El nuevo horario cuesta ${formatMoney(toDbMoney(subMoney(total, money.currentTotal)))} más. Pedile el cambio a recepción.`,
        );
      const result = await reprogramBooking(db, booking, {
        startsAt: new Date(startsAt),
        by: "customer",
        quoteCart,
      });
      await audit(db as never, {
        actor: { type: "customer", userId: actorId! },
        action: "booking.reprogrammed",
        entityType: "booking",
        entityId: booking.id,
        locationId: booking.locationId,
        before: { code: booking.code, startsAt: booking.startsAt.toISOString() },
        after: { startsAt, total: result.newTotal, rebilled: result.rebilled },
      });
    }),
});
