import Link from "next/link";
import { notFound } from "next/navigation";
import { businessDate, nowUtc } from "@/core/dates";
import { loadFamily } from "@/core/customers";
import { getDb } from "@/core/db/client";
import { businessTimeZone } from "@/core/hours";
import { isModuleEnabled } from "@/core/modules";
import { MyConsentSigning } from "@/modules/consents/components/portal-consents";
import { familyConsentStatus } from "@/modules/consents/queries/portal";
import { requirePortalCustomer } from "@/modules/customers/queries/portal";
import { EmptyState, PageHeader } from "@/ui";

export const metadata = {
  title: "Firmar el consentimiento",
  robots: { index: false, follow: false },
};

/** Firmar el deslinde desde el celular, por los chicos de la familia (y por vos, si saltás). */
export default async function SignConsentPage() {
  const { customer } = await requirePortalCustomer();
  if (!(await isModuleEnabled("consents"))) notFound();
  const db = getDb();
  const timeZone = await businessTimeZone(db);
  const family = await loadFamily(db, customer.id, businessDate(nowUtc(), timeZone));
  const status = await familyConsentStatus(db, family, timeZone);
  return (
    <>
      <PageHeader title="Firmar el consentimiento" />
      {!status.version || !status.document ? (
        <EmptyState
          title="Todavía no hay nada para firmar"
          description="Cuando el local publique su texto, lo vas a poder firmar desde acá."
        />
      ) : family.length === 0 ? (
        <div className="flex flex-col items-center gap-3">
          <EmptyState
            title="Primero cargá a tu familia"
            description="La firma es por los chicos que vienen a saltar."
          />
          <Link href="/cuenta/familia" className="font-medium text-brand underline">
            Ir a Mi familia
          </Link>
        </div>
      ) : (
        <MyConsentSigning
          version={{
            id: status.version.id,
            number: status.version.versionNumber,
            documentName: status.document.name,
            content: status.version.content,
          }}
          signerName={`${customer.firstName} ${customer.lastName}`}
          needsDocument={!customer.documentNumber}
          members={status.members.map((member) => ({
            participantId: member.participantId,
            name: member.name,
            covered: member.covered,
            badge: member.badge,
          }))}
        />
      )}
    </>
  );
}
