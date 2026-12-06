import { and, count, eq, gt } from "drizzle-orm";
import { pendingAcceptances } from "../consents/legal";
import { findMyCustomer } from "../customers/portal";
import { nowUtc } from "../dates";
import type { DbExecutor } from "../db/client";
import { bookings, paymentIntents } from "../db/schema";
import { getSetting } from "../settings/service";
import { summarizeBookings } from "./board";
import { releaseSlots } from "./capacity";
import { updateBookingParticipants } from "./detail";
import { createPaymentIntent } from "./payment";
import { createBooking, type QuoteCartFn } from "./service";
import type { BookingLineInput } from "./rules";
import { BookingError } from "./zones";

/**
 * La reserva web (plan de la etapa 4, paso RS8): la retención con sus límites contra el abuso (A18) y lo
 * que el cliente hace con su retención. Siempre del cliente de la sesión (pertenencia, `14`, 2.1).
 */

/** Hasta cuántas reservas esperando el pago puede tener un cliente a la vez (A18). */
export const MAX_ACTIVE_HOLDS = 2;

/** El cliente de la sesión con los datos completos y los términos aceptados (etapa 2). */
export async function requireBookingCustomer(
  db: DbExecutor,
  userId: string,
  options: { consentsOn: boolean },
) {
  const customer = await findMyCustomer(db, userId);
  if (!customer)
    throw new BookingError(
      "profile_incomplete",
      "Antes de reservar, completá tus datos en «Mi cuenta».",
    );
  if (options.consentsOn && (await pendingAcceptances(db, customer.id)).length > 0)
    throw new BookingError(
      "terms_pending",
      "Antes de reservar, aceptá los términos y la política de privacidad en «Mi cuenta».",
    );
  return customer;
}

/**
 * (a) La retención: con el tope de personas y de retenciones activas por cliente, crea la reserva
 * `pending_payment` con su foto del cálculo y el intento de pago, **en la transacción de la acción**.
 */
export async function holdWebBooking(
  db: DbExecutor,
  params: {
    customerId: string;
    locationId: string;
    startsAt: Date;
    lines: BookingLineInput[];
    participantIds: string[];
    quoteCart: QuoteCartFn;
    now?: Date;
  },
) {
  const now = params.now ?? nowUtc();
  const settings = await getSetting("business.bookings");
  const [{ active }] = await db
    .select({ active: count() })
    .from(bookings)
    .where(
      and(
        eq(bookings.customerId, params.customerId),
        eq(bookings.status, "pending_payment"),
        gt(bookings.heldUntil, now),
      ),
    );
  if (Number(active) >= MAX_ACTIVE_HOLDS)
    throw new BookingError(
      "too_many_holds",
      `Ya tenés ${MAX_ACTIVE_HOLDS} reservas esperando el pago: pagá o soltá una antes de hacer otra.`,
    );
  const created = await createBooking(
    db,
    {
      locationId: params.locationId,
      channel: "web",
      customerId: params.customerId,
      startsAt: params.startsAt,
      lines: params.lines,
      participantIds: params.participantIds,
      hold: true,
      now,
    },
    { quoteCart: params.quoteCart },
  );
  if (created.persons > settings.webMaxPersons)
    throw new BookingError(
      "too_many_persons",
      `Por la web se reservan hasta ${settings.webMaxPersons} personas. Para más, escribinos por WhatsApp o vení al local.`,
    );
  const intentId = await createPaymentIntent(
    db,
    { id: created.id, heldUntil: created.heldUntil! },
    created.total,
  );
  return { ...created, intentId };
}

/** Una reserva del cliente por su código (si no es suya: "No encontramos esa reserva"). */
export async function myBooking(db: DbExecutor, customerId: string, code: string, lock = false) {
  const query = db
    .select()
    .from(bookings)
    .where(and(eq(bookings.code, code.toUpperCase()), eq(bookings.customerId, customerId)))
    .limit(1);
  const [row] = lock ? await query.for("update") : await query;
  if (!row) throw new BookingError("booking_not_found", "No encontramos esa reserva.");
  return row;
}

/** El cliente suelta su retención: se liberan las franjas y el intento queda cancelado. */
export async function releaseWebHold(db: DbExecutor, customerId: string, code: string) {
  const booking = await myBooking(db, customerId, code, true);
  if (booking.status !== "pending_payment")
    throw new BookingError("not_held", "Esa reserva ya no está esperando el pago.");
  await releaseSlots(db, [booking.id]);
  await db
    .update(bookings)
    .set({ status: "cancelled", cancelledAt: nowUtc(), cancelReason: "La soltó el cliente" })
    .where(eq(bookings.id, booking.id));
  await db
    .update(paymentIntents)
    .set({ status: "cancelled" })
    .where(and(eq(paymentIntents.bookingId, booking.id), eq(paymentIntents.status, "pending")));
}

/**
 * "Mis reservas" (RS9): las reservas del cliente de la sesión, próximas (de la más cercana) y anteriores
 * (de la más reciente). Solo las suyas.
 */
export async function listMyBookings(db: DbExecutor, customerId: string, now: Date = nowUtc()) {
  const rows = await db
    .select({ id: bookings.id, startsAt: bookings.startsAt, status: bookings.status })
    .from(bookings)
    .where(eq(bookings.customerId, customerId))
    .limit(200);
  const summaries = await summarizeBookings(
    db,
    rows.map((r) => r.id),
  );
  const all = rows.map((row) => summaries.get(row.id)!).filter(Boolean);
  const upcoming = all
    .filter((b) => b.startsAt >= now && b.status !== "cancelled" && b.status !== "expired")
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  const past = all
    .filter((b) => !upcoming.includes(b))
    .sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime());
  return { upcoming, past };
}

/** Cambia quiénes saltan de una reserva propia que todavía no empezó (solo chicos de su familia). */
export async function updateMyBookingParticipants(
  db: DbExecutor,
  customerId: string,
  code: string,
  participantIds: readonly string[],
  now: Date = nowUtc(),
) {
  const booking = await myBooking(db, customerId, code, true);
  if (booking.startsAt <= now)
    throw new BookingError("booking_started", "La reserva ya empezó: no se cambia.");
  await updateBookingParticipants(db, booking, participantIds);
}
