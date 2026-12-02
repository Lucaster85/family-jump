import Link from "next/link";
import { businessDate, nowUtc } from "@/core/dates";
import { loadFamily } from "@/core/customers";
import { businessTimeZone } from "@/core/hours";
import { getDb } from "@/core/db/client";
import { SignOutButton } from "@/modules/customer-auth/components/sign-out-button";
import { requirePortalCustomer } from "@/modules/customers/queries/portal";
import { Card, CardText, CardTitle, PageHeader, icons } from "@/ui";

export const metadata = { title: "Mi cuenta", robots: { index: false, follow: false } };

const ageText = (age: number | null) =>
  age === null ? "" : age === 1 ? " · 1 año" : ` · ${age} años`;

/** Inicio de la cuenta: tu familia a la vista y los accesos, pocos y grandes. */
export default async function AccountPage() {
  const { customer } = await requirePortalCustomer();
  const db = getDb();
  const today = businessDate(nowUtc(), await businessTimeZone(db));
  const family = await loadFamily(db, customer.id, today);
  const links = [
    { href: "/cuenta/familia", label: "Mi familia", icon: icons.Users },
    { href: "/cuenta/datos", label: "Mis datos", icon: icons.UserCog },
    { href: "/cuenta/facturacion", label: "Facturación", icon: icons.FileText },
  ];
  return (
    <>
      <PageHeader title={`Hola, ${customer.firstName}`} action={<SignOutButton />} />
      <div className="flex flex-col gap-5">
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
                </li>
              ))}
            </ul>
          )}
        </Card>
        <nav aria-label="Mi cuenta" className="grid gap-3 sm:grid-cols-3">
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
      </div>
    </>
  );
}
