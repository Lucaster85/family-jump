import { redirect } from "next/navigation";
import { publishedAcceptanceVersions } from "@/core/consents";
import {
  accountOf,
  findClaimableByEmail,
  findMyCustomer,
  marketingText,
  splitFullName,
} from "@/core/customers";
import { getDb } from "@/core/db/client";
import { isModuleEnabled } from "@/core/modules";
import { getSetting } from "@/core/settings";
import { SignOutButton } from "@/modules/customer-auth/components/sign-out-button";
import { getCustomerSession } from "@/modules/customer-auth/queries/session";
import { ClaimByEmailCard, CompleteProfileForm } from "@/modules/customers/components/portal";
import { PageHeader } from "@/ui";

export const metadata = { title: "Completá tus datos", robots: { index: false, follow: false } };

/** Primera entrada: sin ficha todavía. Con ficha, a la cuenta. */
export default async function CompleteProfilePage() {
  const session = await getCustomerSession();
  if (!session) redirect("/ingresar");
  const db = getDb();
  if (await findMyCustomer(db, session.userId)) redirect("/cuenta");
  const account = await accountOf(db, session.userId);
  const legal = (await isModuleEnabled("consents")) ? await publishedAcceptanceVersions(db) : [];
  const identity = await getSetting("business.identity");
  // El email de la cuenta (verificado) coincide con el de una ficha sin cuenta: se ofrece traerla.
  const claimable = await findClaimableByEmail(db, session.email);
  return (
    <>
      <PageHeader
        title="Completá tus datos"
        description="Una sola vez: así en recepción te encuentran rápido y no te piden nada de nuevo."
        action={<SignOutButton />}
      />
      {claimable ? (
        <div className="mb-6">
          <ClaimByEmailCard />
        </div>
      ) : null}
      <CompleteProfileForm
        initial={{ ...splitFullName(account?.name ?? session.name), email: session.email }}
        legal={legal.map((version) => ({ name: version.name, href: version.href }))}
        marketingTexts={{
          email: marketingText("email", identity.name),
          whatsapp: marketingText("whatsapp", identity.name),
        }}
      />
    </>
  );
}
