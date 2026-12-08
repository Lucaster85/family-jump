import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { myBooking } from "@/core/bookings";
import { findMyCustomer } from "@/core/customers";
import { getDb } from "@/core/db/client";
import { isModuleEnabled } from "@/core/modules";
import { BookingError } from "@/core/bookings";
import { WebBookingDone } from "@/modules/bookings/components/web-booking-done";
import { webBookingView } from "@/modules/bookings/web-view";
import { getCustomerSession } from "@/modules/customer-auth/queries/session";

export const metadata = { title: "Tu reserva", robots: { index: false, follow: false } };

/**
 * La pantalla final de la reserva web (RS8): **solo el dueño** la ve (pertenencia, `14`, 2.1). Un código
 * ajeno da "No encontramos esa reserva".
 */
export default async function BookingDonePage({ params }: { params: Promise<{ code: string }> }) {
  await connection();
  if (!(await isModuleEnabled("bookings"))) notFound();
  const session = await getCustomerSession();
  const { code } = await params;
  if (!session) redirect(`/ingresar?volver=/reservar/listo/${encodeURIComponent(code)}`);
  const db = getDb();
  const customer = await findMyCustomer(db, session.userId);
  if (!customer) notFound();
  const booking = await myBooking(db, customer.id, code).catch((error) => {
    if (error instanceof BookingError) return null;
    throw error;
  });
  if (!booking) notFound();
  const view = await webBookingView(db, booking, customer.id);
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-6">
      <WebBookingDone initial={JSON.parse(JSON.stringify(view))} />
    </div>
  );
}
