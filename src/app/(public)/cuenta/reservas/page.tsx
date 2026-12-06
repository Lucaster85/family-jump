import { notFound } from "next/navigation";
import { listMyBookings } from "@/core/bookings";
import { businessDate, localTime } from "@/core/dates";
import { getDb } from "@/core/db/client";
import { businessTimeZone } from "@/core/hours";
import { isModuleEnabled } from "@/core/modules";
import { MyBookings } from "@/modules/bookings/components/my-bookings";
import { requirePortalCustomer } from "@/modules/customers/queries/portal";
import { PageHeader, dayLabel } from "@/ui";

export const metadata = { title: "Mis reservas", robots: { index: false, follow: false } };

/** "Mis reservas" (plan de la etapa 4, paso RS9): solo las del cliente de la sesión. */
export default async function MyBookingsPage() {
  if (!(await isModuleEnabled("bookings"))) notFound();
  const { customer } = await requirePortalCustomer();
  const db = getDb();
  const timeZone = await businessTimeZone(db);
  const { upcoming, past } = await listMyBookings(db, customer.id);
  const item = (b: (typeof upcoming)[number]) => ({
    code: b.code,
    whenText: `${dayLabel(businessDate(b.startsAt, timeZone))} · ${localTime(b.startsAt, timeZone)}`,
    products: b.products,
    persons: b.persons,
    status: b.status,
    statusLabel: b.statusLabel,
  });
  return (
    <>
      <PageHeader title="Mis reservas" />
      <MyBookings upcoming={upcoming.map(item)} past={past.map(item)} />
    </>
  );
}
