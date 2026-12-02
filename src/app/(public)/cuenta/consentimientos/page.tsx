import { notFound } from "next/navigation";
import { listCustomerSignatures } from "@/core/consents";
import { formatDateTime } from "@/core/dates";
import { getDb } from "@/core/db/client";
import { businessTimeZone } from "@/core/hours";
import { isModuleEnabled } from "@/core/modules";
import { MySignatures } from "@/modules/consents/components/portal-consents";
import { requirePortalCustomer } from "@/modules/customers/queries/portal";
import { PageHeader } from "@/ui";

export const metadata = { title: "Mis consentimientos", robots: { index: false, follow: false } };

/** Lo que firmaste y aceptaste, con la versión exacta y el PDF para descargar. */
export default async function MyConsentsPage() {
  const { customer } = await requirePortalCustomer();
  if (!(await isModuleEnabled("consents"))) notFound();
  const db = getDb();
  const [signatures, timeZone] = await Promise.all([
    listCustomerSignatures(db, customer.id),
    businessTimeZone(db),
  ]);
  return (
    <>
      <PageHeader title="Mis consentimientos" />
      <MySignatures
        items={signatures.map((signature) => ({
          id: signature.id,
          title: `${signature.documentName} · versión ${signature.versionNumber}`,
          signedAtText: `${signature.requiresSignature ? "Firmado" : "Aceptado"} el ${formatDateTime(signature.signedAt, timeZone)}`,
          covers: signature.covers.join(", "),
          pdfStatus: signature.pdfStatus,
        }))}
      />
    </>
  );
}
