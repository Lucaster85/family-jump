import { and, eq, like } from "drizzle-orm";
import { needsSignature } from "../consents/coverage";
import { normalizePhone } from "../customers/normalize";
import type { Database, DbExecutor } from "../db/client";
import { bookings, customers, jobs, notificationsLog } from "../db/schema";
import { withTransaction } from "../db/transaction";
import { localTime, nowUtc } from "../dates";
import { sendEmail } from "../email/send";
import type { EmailTemplateData } from "../email/templates";
import { getEnv } from "../env";
import { newId } from "../ids";
import { enqueue } from "../jobs/enqueue";
import { getSetting } from "../settings/service";
import { whatsappLink } from "../web/links";
import { getBookingDetail } from "./detail";

/**
 * Avisos de una reserva (plan de la etapa 4, paso RS11): los emails se encolan **en la misma transacción**
 * que el cambio que los origina; el recordatorio es una tarea con fecha que al correr verifica que la
 * reserva siga confirmada y a la misma hora. Sin proveedor de email quedan registrados como no enviados.
 */

export const REMINDER_JOB = "bookings.reminder";
const reminderKey = (bookingId: string) => `booking-reminder:${bookingId}:`;

/** "sábado 12 de diciembre". */
export function noticeDay(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("es-AR", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
  })
    .format(instant)
    .replace(",", "");
}

function absoluteUrl(path: string): string | null {
  try {
    return new URL(path, getEnv().APP_URL).toString();
  } catch {
    return null;
  }
}

async function noticeFacts(db: DbExecutor, bookingId: string) {
  const detail = await getBookingDetail(db, bookingId);
  if (!detail?.customer) return null;
  const [customer] = await db
    .select({ firstName: customers.firstName, email: customers.email })
    .from(customers)
    .where(eq(customers.id, detail.customer.id))
    .limit(1);
  if (!customer) return null;
  return { detail, customer };
}

type Facts = NonNullable<Awaited<ReturnType<typeof noticeFacts>>>;

async function bookingData({
  detail,
  customer,
}: Facts): Promise<EmailTemplateData<"booking-confirmed">> {
  const consents = (await getSetting("platform.modules")).includes("consents");
  const pending = consents
    ? detail.participants
        .filter((p) => p.coverage && needsSignature(p.coverage))
        .map((p) => `${p.firstName} ${p.lastName}`)
    : [];
  return {
    name: customer.firstName,
    code: detail.code,
    dayText: noticeDay(detail.startsAt, detail.timeZone),
    time: localTime(detail.startsAt, detail.timeZone),
    products: detail.lines.map(
      (line) => `${line.name}${line.variantName ? ` ${line.variantName}` : ""} ×${line.quantity}`,
    ),
    arrivalMinutes: detail.arrivalMinutes,
    pendingConsents: pending,
    consentUrl: pending.length ? absoluteUrl("/cuenta/consentimiento") : null,
    bookingUrl: absoluteUrl(`/cuenta/reservas/${detail.code}`),
  };
}

async function sendBookingEmail(
  db: DbExecutor,
  bookingId: string,
  template: "booking-confirmed" | "booking-reminder" | "booking-reprogrammed" | "booking-cancelled",
): Promise<boolean> {
  const facts = await noticeFacts(db, bookingId);
  if (!facts?.customer.email) return false;
  await sendEmail(db, template, facts.customer.email, await bookingData(facts), {
    type: "booking",
    id: bookingId,
  });
  return true;
}

/** Saca el recordatorio pendiente (o ya corrido) de una reserva. */
export async function discardReminder(db: DbExecutor, bookingId: string): Promise<void> {
  await db
    .delete(jobs)
    .where(and(eq(jobs.type, REMINDER_JOB), like(jobs.dedupeKey, `${reminderKey(bookingId)}%`)));
}

/** El recordatorio a `reminderHoursBefore` del inicio; si ese momento ya pasó, no se encola. */
async function scheduleReminder(db: DbExecutor, bookingId: string, now: Date): Promise<void> {
  await discardReminder(db, bookingId);
  const [booking] = await db
    .select({ startsAt: bookings.startsAt, customerId: bookings.customerId })
    .from(bookings)
    .where(eq(bookings.id, bookingId))
    .limit(1);
  if (!booking?.customerId) return;
  const { reminderHoursBefore } = await getSetting("business.bookings");
  const runAt = new Date(booking.startsAt.getTime() - reminderHoursBefore * 3_600_000);
  if (runAt.getTime() <= now.getTime()) return;
  const startsAt = booking.startsAt.toISOString();
  await enqueue(
    db,
    REMINDER_JOB,
    { bookingId, startsAt },
    { runAt, dedupeKey: `${reminderKey(bookingId)}${startsAt}` },
  );
}

export async function notifyConfirmed(db: DbExecutor, bookingId: string, now = nowUtc()) {
  await sendBookingEmail(db, bookingId, "booking-confirmed");
  await scheduleReminder(db, bookingId, now);
}

export async function notifyReprogrammed(db: DbExecutor, bookingId: string, now = nowUtc()) {
  await sendBookingEmail(db, bookingId, "booking-reprogrammed");
  await scheduleReminder(db, bookingId, now);
}

/** `wasConfirmed`: una retención que nunca se confirmó no genera aviso de cancelación. */
export async function notifyCancelled(db: DbExecutor, bookingId: string, wasConfirmed: boolean) {
  await discardReminder(db, bookingId);
  if (wasConfirmed) await sendBookingEmail(db, bookingId, "booking-cancelled");
}

/** La tarea del recordatorio. Se puede correr dos veces: queda marcada junto con el envío. */
export async function runReminder(
  db: Database,
  params: { jobId: string; bookingId: string; startsAt: string; sent?: boolean },
): Promise<boolean> {
  if (params.sent) return false;
  return withTransaction(
    async (tx) => {
      const [job] = await tx.select().from(jobs).where(eq(jobs.id, params.jobId)).for("update");
      if (!job || (job.payload as { sent?: boolean }).sent) return false;
      const [booking] = await tx
        .select({ status: bookings.status, startsAt: bookings.startsAt })
        .from(bookings)
        .where(eq(bookings.id, params.bookingId))
        .limit(1);
      if (booking?.status !== "confirmed" || booking.startsAt.toISOString() !== params.startsAt)
        return false;
      const sent = await sendBookingEmail(tx, params.bookingId, "booking-reminder");
      await tx
        .update(jobs)
        .set({ payload: { bookingId: params.bookingId, startsAt: params.startsAt, sent: true } })
        .where(eq(jobs.id, params.jobId));
      return sent;
    },
    { db },
  );
}

// ── WhatsApp (sin API) ──────────────────────────────────────────────────────

/**
 * El número para `wa.me`: un teléfono argentino va con 549 adelante (así lo pide WhatsApp para
 * celulares); uno de otro país, como está escrito.
 */
export function whatsappNumber(phone: string): string {
  const foreign = phone.trim().startsWith("+") && !phone.replace(/\D/g, "").startsWith("54");
  const local = normalizePhone(phone);
  return !foreign && local.valid ? `549${local.value}` : phone.replace(/\D/g, "");
}

/** El enlace de WhatsApp con el texto armado acá; el teléfono sale de la ficha del responsable. */
export async function whatsappNotice(db: DbExecutor, bookingId: string) {
  const detail = await getBookingDetail(db, bookingId);
  if (!detail?.customer?.phone) return null;
  const number = whatsappNumber(detail.customer.phone);
  const link = whatsappLink(number);
  if (!link) return null;
  const { name } = await getSetting("business.identity");
  const when = `el ${noticeDay(detail.startsAt, detail.timeZone)} a las ${localTime(detail.startsAt, detail.timeZone)}`;
  const text =
    detail.status === "cancelled"
      ? `¡Hola! Te escribimos de ${name}: cancelamos tu reserva ${detail.code}, que era ${when}.`
      : `¡Hola! Te escribimos de ${name}: tu reserva ${detail.code} es ${when}.` +
        (detail.arrivalMinutes ? ` Llegá ${detail.arrivalMinutes} minutos antes.` : "");
  const [customer] = await db
    .select({ email: customers.email })
    .from(customers)
    .where(eq(customers.id, detail.customer.id))
    .limit(1);
  return {
    url: `${link}?text=${encodeURIComponent(text)}`,
    number,
    text,
    hasEmail: Boolean(customer?.email),
  };
}

/** Deja registrado que alguien del personal abrió el aviso por WhatsApp. */
export async function logWhatsappNotice(db: DbExecutor, bookingId: string): Promise<void> {
  const notice = await whatsappNotice(db, bookingId);
  if (!notice) return;
  const now = nowUtc();
  await db.insert(notificationsLog).values({
    id: newId(),
    channel: "whatsapp_link",
    template: "booking-whatsapp",
    recipient: notice.number,
    relatedType: "booking",
    relatedId: bookingId,
    status: "sent",
    sentAt: now,
    createdAt: now,
    updatedAt: now,
  });
}
