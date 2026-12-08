import Link from "next/link";
import { notFound } from "next/navigation";
import { BookingError, customerReprogramBlocker, moneyOf, myBooking } from "@/core/bookings";
import { loadFamily } from "@/core/customers";
import { businessDate, nowUtc } from "@/core/dates";
import { getDb } from "@/core/db/client";
import { businessTimeZone } from "@/core/hours";
import { isModuleEnabled } from "@/core/modules";
import { getSetting } from "@/core/settings";
import { whatsappLink } from "@/core/web/links";
import { MyReprogramButton } from "@/modules/bookings/components/booking-changes";
import { MyParticipantsEditor } from "@/modules/bookings/components/my-bookings";
import { ConfirmedBooking } from "@/modules/bookings/components/web-booking-done";
import { webBookingView } from "@/modules/bookings/web-view";
import { requirePortalCustomer } from "@/modules/customers/queries/portal";
import { Card, CardText, CardTitle, PageHeader, StatusBadge } from "@/ui";

export const metadata = { title: "Mi reserva", robots: { index: false, follow: false } };

/**
 * Una reserva propia (RS9): lo de la pantalla final más quiénes saltan (mientras no empezó) y "Para
 * cancelar, escribinos". Un código ajeno da "No encontramos esa reserva".
 */
export default async function MyBookingPage({ params }: { params: Promise<{ code: string }> }) {
  if (!(await isModuleEnabled("bookings"))) notFound();
  const { customer } = await requirePortalCustomer();
  const { code } = await params;
  const db = getDb();
  const booking = await myBooking(db, customer.id, code).catch((error) => {
    if (error instanceof BookingError) return null;
    throw error;
  });
  if (!booking) notFound();
  const view = await webBookingView(db, booking, customer.id);
  const timeZone = await businessTimeZone(db);
  const family = (await loadFamily(db, customer.id, businessDate(nowUtc(), timeZone))).map((m) => ({
    id: m.participantId,
    name: `${m.firstName} ${m.lastName}`,
  }));
  const whatsapp = whatsappLink((await getSetting("business.contact")).whatsapp);
  const notStarted = booking.startsAt > nowUtc();
  const open = view.status === "confirmed" || view.status === "pending_payment";
  const settings = await getSetting("business.bookings");
  const blocker =
    view.status === "confirmed"
      ? customerReprogramBlocker({
          status: booking.status,
          paid: (await moneyOf(db, booking.id)).paid,
          startsAt: booking.startsAt,
          now: nowUtc(),
          hoursBefore: settings.customerReprogramHoursBefore,
          timesUsed: booking.customerReprogramCount,
          maxTimes: settings.customerReprogramMax,
        })
      : null;
  return (
    <>
      <PageHeader title="Mi reserva" />
      <div className="flex flex-col gap-4">
        {view.status === "confirmed" ? (
          <ConfirmedBooking view={view} />
        ) : (
          <Card className="flex flex-col gap-2">
            <StatusBadge className="self-start">{view.statusLabel}</StatusBadge>
            <CardTitle>
              {view.dateText} · {view.time}
            </CardTitle>
            {view.status === "pending_payment" ? (
              <Link
                href={`/reservar/listo/${view.code}`}
                className="font-semibold text-brand underline"
              >
                Pagar
              </Link>
            ) : null}
            {view.status === "cancelled" && booking.cancelReason ? (
              <CardText>Cancelada: {booking.cancelReason}</CardText>
            ) : null}
            {view.status === "expired" ? (
              <CardText>Se venció el tiempo para pagar.</CardText>
            ) : null}
            {view.balanceState === "to_refund" ? (
              <CardText>{view.balanceLabel}: te lo devolvemos.</CardText>
            ) : null}
          </Card>
        )}
        {view.status === "confirmed" && notStarted ? (
          <Card className="flex flex-col items-start gap-2">
            <CardTitle>¿Necesitás otro día?</CardTitle>
            {blocker ? (
              <CardText>{blocker}</CardText>
            ) : (
              <MyReprogramButton
                code={view.code}
                today={businessDate(nowUtc(), timeZone)}
                date={businessDate(booking.startsAt, timeZone)}
                whatsapp={whatsapp}
              />
            )}
          </Card>
        ) : null}
        {open && notStarted ? (
          <MyParticipantsEditor
            code={view.code}
            family={family}
            selected={view.participants.map((p) => p.id)}
            persons={view.persons}
          />
        ) : null}
        {open ? (
          <Card className="flex flex-col gap-2">
            <CardTitle>Para cancelar, escribinos</CardTitle>
            {whatsapp ? (
              <a href={whatsapp} className="font-semibold text-brand underline">
                Escribinos por WhatsApp
              </a>
            ) : (
              <CardText>Comunicate con el local.</CardText>
            )}
          </Card>
        ) : null}
        <Link href="/cuenta/reservas" className="font-semibold text-brand underline">
          Volver a mis reservas
        </Link>
      </div>
    </>
  );
}
