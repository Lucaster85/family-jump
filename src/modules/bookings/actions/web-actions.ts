"use server";

import { and, asc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import {
  BookingError,
  bookableCatalog,
  getDayAvailability,
  getMonthAvailability,
  getPaymentProvider,
  handlePaymentUpdate,
  holdWebBooking,
  latestIntentOf,
  loadBookables,
  locationTimeZone,
  myBooking,
  onlineBookingAvailable,
  releaseWebHold,
  requireBookingCustomer,
  resolveLineNeeds,
  startCheckout,
} from "@/core/bookings";
import { getCaptcha } from "@/core/captcha";
import { findMyCustomer } from "@/core/customers/portal";
import type { Database, DbExecutor } from "@/core/db/client";
import { bookings, locations, paymentIntents } from "@/core/db/schema";
import { withTransaction } from "@/core/db/transaction";
import { getEnv } from "@/core/env";
import { runOnce } from "@/core/idempotency";
import { isModuleEnabled } from "@/core/modules";
import { formatMoney } from "@/core/money";
import { FakePaymentProvider } from "@/core/providers/payments";
import { rateLimit, rateLimitKey } from "@/core/rate-limit";
import { localTime, nowUtc } from "@/core/dates";
import { defineAction } from "@/modules/_shared/action";
import { ActionError, MESSAGES } from "@/modules/_shared/errors";
import { quoteCart } from "@/modules/catalog/pricing";
import { loadProductCards } from "@/modules/web/catalog-blocks";
import { asAction } from "../errors";
import { bookingLinesSchema, instantSchema } from "../schemas";
import { webBookingView } from "../web-view";

/**
 * La reserva web (plan de la etapa 4, paso RS8). Las consultas públicas tienen límite por IP y **solo
 * muestran colores y "Quedan N" con 10 o menos**: nunca reservas, nombres ni capacidad (A19). Retener exige
 * la cuenta del cliente (punto 3 de 2.3), sus datos completos y los términos aceptados, el captcha y los
 * límites contra el abuso (A18). El precio sale siempre de `quoteCart`.
 */

const AVAILABILITY_LIMIT = { limit: 120, windowSeconds: 60 };
const QUOTE_LIMIT = { limit: 60, windowSeconds: 60 };
const HOLD_PER_IP = { limit: 10, windowSeconds: 3600 };
const HOLD_PER_CUSTOMER = { limit: 5, windowSeconds: 3600 };
const QUEDAN_HASTA = 10;

async function requireOnline() {
  if (!(await onlineBookingAvailable()))
    throw new ActionError(
      "unavailable",
      "Por ahora la reserva online no está disponible: reservá por WhatsApp o en el local.",
    );
}

/** La sede de la reserva web: la primera activa (la web vende una sola sede en esta etapa). */
async function webLocationId(db: DbExecutor): Promise<string> {
  const [row] = await db
    .select({ id: locations.id })
    .from(locations)
    .where(and(eq(locations.isActive, true), isNull(locations.archivedAt)))
    .orderBy(asc(locations.name))
    .limit(1);
  if (!row) throw new ActionError("unavailable", "Por ahora la reserva online no está disponible.");
  return row.id;
}

/** Saltos y combos con salto que se venden en la web, y los adicionales (medias). */
export const getWebBookingOptionsAction = defineAction({
  name: "bookings.web.options",
  access: { kind: "public" },
  rateLimit: AVAILABILITY_LIMIT,
  input: z.object({}),
  handler: (_input, { db }) =>
    asAction(async () => {
      await requireOnline();
      const { jumps, extras } = await bookableCatalog(db, "web");
      const cards = await loadProductCards(
        db as Database,
        [...jumps, ...extras].map((p) => p.id),
      );
      const view = (p: { id: string; name: string }) => {
        const card = cards.get(p.id);
        return {
          id: p.id,
          name: p.name,
          shortDescription: card?.shortDescription ?? null,
          imageUrl: card?.image?.sources[0]?.url ?? card?.image?.fullUrl ?? null,
          priceText: card?.priceText ?? "",
        };
      };
      return { jumps: jumps.map(view), extras: extras.map(view) };
    }),
});

const linesInput = bookingLinesSchema;

/** Disponibilidad pública: los días de un mes o las horas de un día, solo con colores y "Quedan N". */
export const getWebAvailabilityAction = defineAction({
  name: "bookings.web.availability",
  access: { kind: "public" },
  rateLimit: AVAILABILITY_LIMIT,
  input: z.union([
    z.object({ lines: linesInput, month: z.string().regex(/^\d{4}-\d{2}$/) }),
    z.object({ lines: linesInput, date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
  ]),
  handler: (input, { db }) =>
    asAction(async () => {
      await requireOnline();
      const locationId = await webLocationId(db);
      if ("month" in input) {
        const { days } = await getMonthAvailability(db, {
          locationId,
          lines: input.lines,
          channel: "web",
          month: input.month,
        });
        return { days, hours: [] };
      }
      const timeZone = await locationTimeZone(db, locationId);
      const { hours } = await getDayAvailability(db, {
        locationId,
        lines: input.lines,
        channel: "web",
        date: input.date,
      });
      return {
        days: [],
        hours: hours.map((hour) => ({
          value: hour.startsAt.toISOString(),
          time: localTime(hour.startsAt, timeZone),
          status: hour.status,
          sellable: hour.sellable,
          // Nunca la capacidad ni lo reservado: solo "Quedan N" cuando quedan pocos.
          note: hour.sellable
            ? hour.free <= QUEDAN_HASTA
              ? `Quedan ${hour.free}`
              : null
            : hour.reason === "Fuera de horario" || hour.reason === "Bloqueado"
              ? "No disponible"
              : hour.reason?.startsWith("Quedan")
                ? "Completo"
                : hour.reason,
        })),
      };
    }),
});

/** El total de cada hora de un día (el precio cambia por regla y por promo), o el resumen de una hora. */
export const quoteWebBookingAction = defineAction({
  name: "bookings.web.quote",
  access: { kind: "public" },
  rateLimit: QUOTE_LIMIT,
  input: z.union([
    z.object({ lines: linesInput, hours: z.array(instantSchema).min(1).max(24) }),
    z.object({ lines: linesInput, startsAt: instantSchema }),
  ]),
  handler: (input, { db }) =>
    asAction(async () => {
      await requireOnline();
      const locationId = await webLocationId(db);
      const catalog = await loadBookables(
        db,
        input.lines.map((l) => l.productId),
      );
      const needs = resolveLineNeeds(input.lines, catalog, "web");
      const quoteAt = (startsAt: string) =>
        quoteCart(db, {
          lines: input.lines.map((line) => ({ ...line, useAt: new Date(startsAt) })),
          locationId,
          purchasedAt: nowUtc(),
          channel: "web",
        });
      if ("hours" in input) {
        const totals = [];
        for (const hour of input.hours)
          totals.push({ value: hour, total: formatMoney((await quoteAt(hour)).total) });
        return { totals, summary: null };
      }
      const quote = await quoteAt(input.startsAt);
      return {
        totals: [],
        summary: {
          lines: quote.lines.map((line) => ({
            name: line.productName,
            quantity: line.quantity,
            discounts: line.discounts.map((d) => `${d.label} · −${formatMoney(d.amount)}`),
            total: formatMoney(line.total),
          })),
          total: quote.total,
          totalText: formatMoney(quote.total),
          persons: needs.reduce((sum, need) => sum + need.persons, 0),
          arrivalMinutes: Math.max(0, ...needs.map((n) => n.jump.arrivalMinutes)),
        },
      };
    }),
});

/**
 * Reservar y pagar: retiene la reserva (y su intento de pago) en una transacción, idempotente por la
 * clave del formulario; después, **afuera** de la transacción, pide el checkout al proveedor y lo guarda.
 * Si el proveedor falla, la reserva sigue retenida y la pantalla ofrece "Reintentar el pago".
 */
export const holdWebBookingAction = defineAction({
  name: "bookings.web.hold",
  access: { kind: "customer" },
  module: "bookings",
  rateLimit: HOLD_PER_IP,
  input: z.object({
    lines: linesInput,
    startsAt: instantSchema,
    participantIds: z.array(z.string().length(26)).max(100).default([]),
    captchaToken: z.string().max(2048).default(""),
    requestKey: z.string().min(8).max(64),
  }),
  handler: (input, { db, actorId, clientIp }) =>
    asAction(async () => {
      await requireOnline();
      // Cada intento cuenta para el límite por cliente (también los que fallan el captcha).
      const limited = await rateLimit(
        db as Database,
        rateLimitKey("hold", "customer", actorId ?? ""),
        HOLD_PER_CUSTOMER,
      );
      if (!limited.allowed) throw new ActionError("rate_limited", MESSAGES.rateLimited);
      const captcha = getCaptcha();
      if (captcha.enabled && !(await captcha.verify(input.captchaToken, clientIp)))
        throw new ActionError(
          "captcha_failed",
          "No pudimos comprobar que sos una persona. Probá de nuevo.",
        );
      const consentsOn = await isModuleEnabled("consents");
      const locationId = await webLocationId(db);
      const outcome = await withTransaction(
        (tx) =>
          runOnce(
            tx,
            { key: input.requestKey, action: "bookings.web.hold", actor: actorId },
            async () => {
              const customer = await requireBookingCustomer(tx, actorId!, { consentsOn });
              const held = await holdWebBooking(tx, {
                customerId: customer.id,
                locationId,
                startsAt: new Date(input.startsAt),
                lines: input.lines,
                participantIds: input.participantIds,
                quoteCart,
              });
              return {
                code: held.code,
                intentId: held.intentId,
                amount: held.total,
                heldUntil: held.heldUntil!.toISOString(),
              };
            },
          ),
        { db: db as Database },
      );
      if ("conflict" in outcome)
        throw new ActionError("idempotency_conflict", MESSAGES.idempotencyConflict);
      const held = outcome.value as {
        code: string;
        intentId: string;
        amount: string;
        heldUntil: string;
      };
      return { code: held.code, checkoutUrl: await checkoutFor(db as Database, held) };
    }),
});

/** Pide (o reutiliza) el checkout del intento. `null` si el proveedor falló: se puede reintentar. */
async function checkoutFor(
  db: Database,
  held: { code: string; intentId: string; amount: string; heldUntil: string },
): Promise<string | null> {
  const [intent] = await db
    .select({ checkoutUrl: paymentIntents.checkoutUrl })
    .from(paymentIntents)
    .where(eq(paymentIntents.id, held.intentId))
    .limit(1);
  if (intent?.checkoutUrl) return intent.checkoutUrl;
  try {
    return await startCheckout(db, {
      intentId: held.intentId,
      amount: held.amount,
      description: `Reserva ${held.code}`,
      expiresAt: new Date(held.heldUntil),
      returnUrl: `${getEnv().APP_URL.replace(/\/$/, "")}/reservar/listo/${held.code}`,
    });
  } catch (error) {
    console.error("No se pudo pedir el checkout:", error);
    return null;
  }
}

async function myCustomerId(db: DbExecutor, userId: string | null) {
  const customer = userId ? await findMyCustomer(db, userId) : null;
  if (!customer) throw new BookingError("booking_not_found", "No encontramos esa reserva.");
  return customer.id;
}

const code = z.string().trim().min(1).max(10);

/** El cliente suelta su retención (libera los lugares). */
export const cancelWebHoldAction = defineAction({
  name: "bookings.web.release",
  access: { kind: "customer" },
  module: "bookings",
  transactional: true,
  input: z.object({ code }),
  handler: ({ code: bookingCode }, { db, actorId }) =>
    asAction(async () => {
      await releaseWebHold(db, await myCustomerId(db, actorId), bookingCode);
    }),
});

/** Vuelve a pedir el checkout si la retención sigue. */
export const retryWebPaymentAction = defineAction({
  name: "bookings.web.retry",
  access: { kind: "customer" },
  module: "bookings",
  rateLimit: { limit: 20, windowSeconds: 3600 },
  input: z.object({ code }),
  handler: ({ code: bookingCode }, { db, actorId }) =>
    asAction(async () => {
      await requireOnline();
      const booking = await myBooking(db, await myCustomerId(db, actorId), bookingCode);
      if (
        booking.status !== "pending_payment" ||
        !booking.heldUntil ||
        booking.heldUntil <= nowUtc()
      )
        throw new BookingError("not_held", "Esa reserva ya no está esperando el pago.");
      const intent = await latestIntentOf(db, booking.id);
      if (!intent || intent.status === "approved")
        throw new BookingError("not_held", "Esa reserva ya no está esperando el pago.");
      if (intent.status !== "pending")
        await (db as Database)
          .update(paymentIntents)
          .set({ status: "pending", checkoutUrl: null })
          .where(eq(paymentIntents.id, intent.id));
      const checkoutUrl = await checkoutFor(db as Database, {
        code: booking.code,
        intentId: intent.id,
        amount: intent.amount,
        heldUntil: booking.heldUntil.toISOString(),
      });
      if (!checkoutUrl)
        throw new BookingError("checkout_failed", "No pudimos abrir el pago. Probá de nuevo.");
      return { checkoutUrl };
    }),
});

/** El estado de una reserva propia (la pantalla final la consulta en vivo hasta que se confirma). */
export const getMyWebBookingAction = defineAction({
  name: "bookings.web.mine",
  access: { kind: "customer" },
  module: "bookings",
  input: z.object({ code }),
  handler: ({ code: bookingCode }, { db, actorId }) =>
    asAction(async () => {
      const customerId = await myCustomerId(db, actorId);
      return webBookingView(db, await myBooking(db, customerId, bookingCode), customerId);
    }),
});

/**
 * El checkout simulado (solo con `PAYMENT_PROVIDER=fake`): "Aprobar" o "Rechazar" deciden el resultado y
 * se procesa por el mismo punto de entrada que usará Mercado Pago (`handlePaymentUpdate`).
 */
export const simulateFakePaymentAction = defineAction({
  name: "bookings.web.fakePayment",
  access: { kind: "customer" },
  module: "bookings",
  input: z.object({ reference: z.string().length(26), outcome: z.enum(["approve", "reject"]) }),
  handler: ({ reference, outcome }, { db, actorId }) =>
    asAction(async () => {
      const provider = getPaymentProvider();
      if (!(provider instanceof FakePaymentProvider))
        throw new ActionError("not_found", "No encontramos ese pago.");
      const customerId = await myCustomerId(db, actorId);
      const intent = await (db as Database)
        .select()
        .from(paymentIntents)
        .where(eq(paymentIntents.id, reference))
        .limit(1)
        .then((rows) => rows[0]);
      if (!intent) throw new ActionError("not_found", "No encontramos ese pago.");
      const owned = await myBookingById(db, customerId, intent.bookingId);
      provider.decide(reference, outcome === "approve" ? "approved" : "rejected", intent.amount);
      const result = await handlePaymentUpdate(db as Database, reference);
      return { code: owned.code, outcome: result.outcome };
    }),
});

async function myBookingById(db: DbExecutor, customerId: string, bookingId: string) {
  const [row] = await db
    .select()
    .from(bookings)
    .where(and(eq(bookings.id, bookingId), eq(bookings.customerId, customerId)))
    .limit(1);
  if (!row) throw new ActionError("not_found", "No encontramos ese pago.");
  return row;
}
