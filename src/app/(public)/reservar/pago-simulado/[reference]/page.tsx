import { notFound } from "next/navigation";
import { connection } from "next/server";
import { eq } from "drizzle-orm";
import { getPaymentProvider } from "@/core/bookings";
import { findMyCustomer } from "@/core/customers";
import { getDb } from "@/core/db/client";
import { bookings, paymentIntents } from "@/core/db/schema";
import { formatMoney } from "@/core/money";
import { FakePaymentProvider } from "@/core/providers/payments";
import { FakeCheckout } from "@/modules/bookings/components/web-booking-done";
import { getCustomerSession } from "@/modules/customer-auth/queries/session";

export const metadata = { title: "Pago simulado", robots: { index: false, follow: false } };

/** El checkout del pago simulado (solo con `PAYMENT_PROVIDER=fake`; con otro proveedor, no existe). */
export default async function FakeCheckoutPage({
  params,
}: {
  params: Promise<{ reference: string }>;
}) {
  await connection();
  if (!(getPaymentProvider() instanceof FakePaymentProvider)) notFound();
  const session = await getCustomerSession();
  if (!session) notFound();
  const db = getDb();
  const customer = await findMyCustomer(db, session.userId);
  const { reference } = await params;
  const [row] = await db
    .select({ amount: paymentIntents.amount, code: bookings.code, customerId: bookings.customerId })
    .from(paymentIntents)
    .innerJoin(bookings, eq(bookings.id, paymentIntents.bookingId))
    .where(eq(paymentIntents.id, reference))
    .limit(1);
  if (!row || !customer || row.customerId !== customer.id) notFound();
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-10">
      <FakeCheckout reference={reference} amountText={formatMoney(row.amount)} code={row.code} />
    </div>
  );
}
