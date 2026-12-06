import { connection } from "next/server";
import { bookableCatalog, onlineBookingAvailable } from "@/core/bookings";
import { getCaptcha } from "@/core/captcha";
import { findMyCustomer, loadFamily } from "@/core/customers";
import { businessDate, nowUtc } from "@/core/dates";
import { getDb } from "@/core/db/client";
import { businessTimeZone } from "@/core/hours";
import { getSetting } from "@/core/settings";
import { addDays } from "@/core/pricing/week-map";
import { whatsappLink } from "@/core/web/links";
import { WebBookingFlow } from "@/modules/bookings/components/web-booking-flow";
import { getCustomerSession } from "@/modules/customer-auth/queries/session";
import { getBusinessName } from "@/modules/_shared/brand";
import { loadProductCards } from "@/modules/web/catalog-blocks";
import { Card, CardText, CardTitle, PillLink } from "@/ui";

export async function generateMetadata() {
  return { title: `Reservar | ${await getBusinessName()}` };
}

/**
 * La reserva web (plan de la etapa 4, paso RS8). Se ve la disponibilidad sin entrar; para reservar hay que
 * entrar con una cuenta. Con el proveedor de pago `none` o el módulo apagado: "reservá por WhatsApp".
 */
export default async function BookPage() {
  await connection();
  const db = getDb();
  if (!(await onlineBookingAvailable())) {
    const whatsapp = whatsappLink((await getSetting("business.contact")).whatsapp);
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-8">
        <Card className="flex flex-col gap-3">
          <CardTitle>Por ahora reservá por WhatsApp o en el local</CardTitle>
          <CardText>La reserva online todavía no está disponible.</CardText>
          {whatsapp ? <PillLink href={whatsapp}>Escribinos por WhatsApp</PillLink> : null}
        </Card>
      </div>
    );
  }
  const timeZone = await businessTimeZone(db);
  const today = businessDate(nowUtc(), timeZone);
  const { horizonDays } = await getSetting("business.bookings");
  const { jumps, extras } = await bookableCatalog(db, "web");
  const cards = await loadProductCards(
    db,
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
  const session = await getCustomerSession();
  const customer = session ? await findMyCustomer(db, session.userId) : null;
  const family = customer
    ? (await loadFamily(db, customer.id, today)).map((m) => ({
        id: m.participantId,
        name: `${m.firstName} ${m.lastName}`,
      }))
    : [];
  const siteKey = getCaptcha().enabled
    ? (await getSetting("platform.captcha")).turnstileSiteKey
    : "";
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
      <h1 className="text-3xl font-bold">Reservar</h1>
      <WebBookingFlow
        jumps={jumps.map(view)}
        extras={extras.map(view)}
        loggedIn={session !== null}
        profileComplete={customer !== null}
        family={family}
        thisMonth={today.slice(0, 7)}
        lastMonth={addDays(today, horizonDays).slice(0, 7)}
        siteKey={siteKey}
      />
    </div>
  );
}
