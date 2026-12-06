import Link from "next/link";
import { listMyBookings } from "@/core/bookings";
import { businessDate, localTime, nowUtc } from "@/core/dates";
import { loadFamily } from "@/core/customers";
import { businessTimeZone } from "@/core/hours";
import { getDb } from "@/core/db/client";
import { isModuleEnabled } from "@/core/modules";
import { familyConsentStatus } from "@/modules/consents/queries/portal";
import { SignOutButton } from "@/modules/customer-auth/components/sign-out-button";
import { requirePortalCustomer } from "@/modules/customers/queries/portal";
import { Card, CardText, CardTitle, PageHeader, StatusBadge, dayLabel, icons } from "@/ui";

export const metadata = { title: "Mi cuenta", robots: { index: false, follow: false } };

const ageText = (age: number | null) =>
  age === null ? "" : age === 1 ? " · 1 año" : ` · ${age} años`;

/** Inicio de la cuenta: tu familia a la vista y los accesos, pocos y grandes. */
export default async function AccountPage() {
  const { customer } = await requirePortalCustomer();
  const db = getDb();
  const timeZone = await businessTimeZone(db);
  const today = businessDate(nowUtc(), timeZone);
  const family = await loadFamily(db, customer.id, today);
  const consentsOn = await isModuleEnabled("consents");
  const consent = consentsOn ? await familyConsentStatus(db, family, timeZone) : null;
  const badges = new Map(consent?.members.map((member) => [member.participantId, member.badge]));
  // Etapa 4 (RS9): la próxima reserva arriba, y "Mis reservas" entre los accesos.
  const bookingsOn = await isModuleEnabled("bookings");
  const next = bookingsOn ? (await listMyBookings(db, customer.id)).upcoming[0] : undefined;
  const links = [
    ...(bookingsOn
      ? [{ href: "/cuenta/reservas", label: "Mis reservas", icon: icons.CalendarCheck }]
      : []),
    { href: "/cuenta/familia", label: "Mi familia", icon: icons.Users },
    ...(consentsOn
      ? [{ href: "/cuenta/consentimientos", label: "Consentimientos", icon: icons.ShieldCheck }]
      : []),
    { href: "/cuenta/datos", label: "Mis datos", icon: icons.UserCog },
    { href: "/cuenta/comunicaciones", label: "Comunicaciones", icon: icons.Mail },
    { href: "/cuenta/facturacion", label: "Facturación", icon: icons.FileText },
  ];
  return (
    <>
      <PageHeader title={`Hola, ${customer.firstName}`} action={<SignOutButton />} />
      <div className="flex flex-col gap-5">
        {next ? (
          <Card className="flex flex-col gap-1">
            <CardText className="text-sm">Tu próxima reserva</CardText>
            <Link
              href={`/cuenta/reservas/${next.code}`}
              className="text-xl font-semibold underline-offset-4 hover:underline"
            >
              {dayLabel(businessDate(next.startsAt, timeZone))} ·{" "}
              {localTime(next.startsAt, timeZone)}
            </Link>
            <CardText className="text-sm">
              {next.statusLabel} · {next.persons} {next.persons === 1 ? "persona" : "personas"}
            </CardText>
          </Card>
        ) : null}
        {consent && consent.pending.length > 0 ? (
          <div
            role="status"
            className="flex flex-col gap-2 rounded-ui border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center"
          >
            <p className="flex-1 text-base">
              <strong>Falta firmar el consentimiento</strong> de{" "}
              {consent.pending.map((member) => member.name).join(", ")}.
            </p>
            <Link
              href="/cuenta/consentimiento"
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-brand px-5 font-semibold text-brand-foreground"
            >
              Firmar
            </Link>
          </div>
        ) : null}
        <Card className="flex flex-col gap-2">
          <CardTitle>Mi familia</CardTitle>
          {family.length === 0 ? (
            <CardText>Todavía no cargaste a nadie. Sumá a los chicos que vienen a saltar.</CardText>
          ) : (
            <ul className="flex flex-col gap-1">
              {family.map((member) => (
                <li key={member.participantId} className="text-base">
                  <strong>
                    {member.firstName} {member.lastName}
                  </strong>
                  {member.relationship === "self" ? " (vos)" : ""}
                  {ageText(member.age)}
                  {badges.get(member.participantId) ? (
                    <StatusBadge tone={badges.get(member.participantId)!.tone} className="ml-2">
                      {badges.get(member.participantId)!.text}
                    </StatusBadge>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <nav aria-label="Mi cuenta" className="grid gap-3 sm:grid-cols-2">
          {links.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="flex min-h-16 items-center gap-3 rounded-ui border border-border bg-card px-4 text-lg font-semibold hover:bg-muted"
            >
              <Icon className="size-6 text-brand" aria-hidden />
              {label}
            </Link>
          ))}
        </nav>
        <Link
          href="/cuenta/vincular"
          className="self-start text-base font-medium text-brand underline"
        >
          ¿Ya eras cliente? Traé tus datos
        </Link>
      </div>
    </>
  );
}
