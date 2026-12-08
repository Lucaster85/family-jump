import { and, eq } from "drizzle-orm";
import { getCaptcha } from "../captcha";
import { businessDate, nowUtc } from "../dates";
import type { Database, DbExecutor } from "../db/client";
import { bookingItems, bookings, locations, paymentIntents, payments } from "../db/schema";
import { withTransaction } from "../db/transaction";
import { getEnv } from "../env";
import { newId } from "../ids";
import { compareMoney, toDbMoney } from "../money";
import { createPaymentProvider, type PaymentProvider } from "../providers/payments";
import { createSale, creditSale } from "../sales/service";
import { notifyConfirmed } from "./notices";
import { saleLinesFromQuote } from "../sales/snapshot";
import { getSetting } from "../settings/service";
import { addDays } from "../pricing/week-map";
import { reserveSlots } from "./capacity";
import { catalogFactsOf, quoteSnapshotSchema } from "./service";
import { BookingError } from "./zones";

/**
 * El pago de la reserva web (plan de la etapa 4, sección 4.6). Tres pasos (`09`, 2.8): (a) la transacción
 * de la retención guarda la reserva y un intento de pago `pending` con referencia propia; (b) afuera,
 * `createCheckout`; (c) se guarda lo que devolvió. `handlePaymentUpdate` es el punto de entrada que usa
 * la etapa 5 con los avisos de Mercado Pago: consulta al proveedor antes de actuar y es idempotente.
 */

let provider: PaymentProvider | undefined;

/** El proveedor de pago de este proceso (de `PAYMENT_PROVIDER`). */
export function getPaymentProvider(): PaymentProvider {
  provider ??= createPaymentProvider(getEnv());
  return provider;
}

/** Solo para las pruebas: reemplaza el proveedor. Sin argumento, vuelve al de la configuración. */
export function setPaymentProvider(next?: PaymentProvider): void {
  provider = next;
}

/**
 * ¿Se ofrece la reserva online? (A20) Con el módulo de reservas prendido y un proveedor de pago distinto
 * de `none`. En producción, además, con la protección contra robots configurada (A18).
 */
export async function onlineBookingAvailable(): Promise<boolean> {
  const modules = await getSetting("platform.modules");
  if (!modules.includes("bookings") || !getPaymentProvider().enabled) return false;
  return getCaptcha().enabled || getEnv().APP_ENV !== "production";
}

/** (a) El intento de pago de una reserva retenida, en la misma transacción que la retención. */
export async function createPaymentIntent(
  db: DbExecutor,
  booking: { id: string; heldUntil: Date },
  amount: string,
): Promise<string> {
  const id = newId();
  await db.insert(paymentIntents).values({
    id,
    bookingId: booking.id,
    amount: toDbMoney(amount),
    provider: getPaymentProvider().name,
    status: "pending",
    expiresAt: booking.heldUntil,
  });
  return id;
}

/** (b) y (c): pide el checkout al proveedor (afuera de toda transacción) y guarda lo que devolvió. */
export async function startCheckout(
  db: Database,
  params: {
    intentId: string;
    amount: string;
    description: string;
    expiresAt: Date;
    returnUrl: string;
  },
): Promise<string> {
  const result = await getPaymentProvider().createCheckout({
    reference: params.intentId,
    amount: params.amount,
    description: params.description,
    expiresAt: params.expiresAt,
    returnUrl: params.returnUrl,
  });
  await db
    .update(paymentIntents)
    .set({
      checkoutUrl: result.checkoutUrl.slice(0, 500),
      providerPaymentId: result.providerPaymentId ?? null,
    })
    .where(eq(paymentIntents.id, params.intentId));
  return result.checkoutUrl;
}

export type PaymentUpdateResult =
  | { outcome: "confirmed"; bookingId: string }
  | { outcome: "late_refund"; bookingId: string }
  | { outcome: "already_processed"; bookingId: string }
  | { outcome: "rejected" | "cancelled" | "pending"; bookingId: string };

/**
 * Procesa el resultado de un pago. Consulta al proveedor (no se cree lo que llega de afuera), verifica
 * que el importe coincida con el del intento y, en **una** transacción:
 * - **Aprobado:** intento `approved`; se **agregan** la venta (desde la foto del cálculo) y el cobro; la
 *   reserva queda `confirmed`. Si la retención había vencido y las franjas ya no tienen lugar, la venta se
 *   acredita ("Sin lugar al llegar el pago") y la reserva queda vencida con **saldo a devolver**.
 * - **Rechazado o cancelado:** el intento queda así y la reserva sigue retenida hasta su vencimiento.
 * - **Idempotente:** un intento ya aprobado no se procesa dos veces.
 */
export async function handlePaymentUpdate(
  db: Database,
  reference: string,
  options: { now?: Date } = {},
): Promise<PaymentUpdateResult> {
  const remote = await getPaymentProvider().getPayment(reference);
  return withTransaction(
    async (tx) => {
      const now = options.now ?? nowUtc();
      const [intent] = await tx
        .select()
        .from(paymentIntents)
        .where(eq(paymentIntents.id, reference))
        .limit(1)
        .for("update");
      if (!intent) throw new BookingError("intent_not_found", "No encontramos ese pago.");
      if (intent.status === "approved")
        return { outcome: "already_processed", bookingId: intent.bookingId };
      if (remote.status === "pending") return { outcome: "pending", bookingId: intent.bookingId };
      if (remote.status === "rejected" || remote.status === "cancelled") {
        if (intent.status === "pending")
          await tx
            .update(paymentIntents)
            .set({ status: remote.status })
            .where(eq(paymentIntents.id, intent.id));
        return { outcome: remote.status, bookingId: intent.bookingId };
      }

      // Aprobado: el importe tiene que coincidir con el del intento.
      if (!remote.amount || compareMoney(remote.amount, intent.amount) !== 0)
        throw new BookingError(
          "amount_mismatch",
          "El importe del pago no coincide con el de la reserva.",
        );
      const [booking] = await tx
        .select()
        .from(bookings)
        .where(eq(bookings.id, intent.bookingId))
        .limit(1)
        .for("update");
      const snapshot = quoteSnapshotSchema.parse(booking.quoteSnapshot);
      await tx
        .update(paymentIntents)
        .set({ status: "approved", providerPaymentId: remote.providerPaymentId })
        .where(eq(paymentIntents.id, intent.id));

      const [location] = await tx
        .select({ timezone: locations.timezone })
        .from(locations)
        .where(eq(locations.id, booking.locationId))
        .limit(1);
      const timeZone = location?.timezone ?? "America/Argentina/Buenos_Aires";
      const sale = await createSale(
        tx,
        {
          locationId: booking.locationId,
          bookingId: booking.id,
          context: "booking",
          channel: "web",
          customerId: booking.customerId,
          organizationId: booking.organizationId,
        },
        saleLinesFromQuote(snapshot, await catalogFactsOf(tx, snapshot), {
          useAt: new Map(snapshot.lines.map((_, index) => [index, booking.startsAt])),
          manual: snapshot.manual,
        }),
        { now },
      );
      const paidAt = remote.approvedAt ?? now;
      await tx.insert(payments).values({
        id: newId(),
        saleId: sale.id,
        bookingId: booking.id,
        paymentIntentId: intent.id,
        amount: intent.amount,
        method: "online",
        provider: intent.provider,
        providerPaymentId: remote.providerPaymentId,
        businessDate: businessDate(paidAt, timeZone),
        paidAt,
      });

      // ¿Sigue teniendo el lugar? Retenida (aunque haya vencido, si nadie la liberó): sí.
      let room = booking.status === "pending_payment";
      if (!room && booking.status === "expired") {
        try {
          const items = await tx
            .select()
            .from(bookingItems)
            .where(and(eq(bookingItems.bookingId, booking.id), eq(bookingItems.status, "active")));
          const settings = await getSetting("business.bookings");
          await reserveSlots(
            tx,
            booking.locationId,
            items.map((item) => ({
              bookingItemId: item.id,
              zoneId: item.zoneId,
              startsAt: item.startsAt,
              slotCount: item.slotCount,
              persons: item.persons,
            })),
            {
              now,
              currentSlotMinutes: settings.webCurrentSlotMinutes,
              lastDate: addDays(businessDate(now, timeZone), settings.horizonDays),
            },
          );
          room = true;
        } catch (error) {
          if (!(error instanceof BookingError)) throw error;
          room = false;
        }
      }
      if (room) {
        await tx
          .update(bookings)
          .set({ status: "confirmed", expiredAt: null })
          .where(eq(bookings.id, booking.id));
        await notifyConfirmed(tx, booking.id, now);
        return { outcome: "confirmed", bookingId: booking.id };
      }
      // El pago llegó tarde y el lugar ya no estaba: la venta se acredita y queda a devolver.
      await creditSale(tx, {
        saleId: sale.id,
        reason:
          booking.status === "cancelled"
            ? "La reserva estaba cancelada"
            : "Sin lugar al llegar el pago",
        now,
      });
      return { outcome: "late_refund", bookingId: booking.id };
    },
    { db },
  );
}

/** El intento de pago vigente (el último) de una reserva. */
export async function latestIntentOf(db: DbExecutor, bookingId: string) {
  const rows = await db
    .select()
    .from(paymentIntents)
    .where(eq(paymentIntents.bookingId, bookingId));
  return rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0] ?? null;
}
