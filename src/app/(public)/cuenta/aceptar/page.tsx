import { redirect } from "next/navigation";
import { pendingAcceptances } from "@/core/consents";
import { getDb } from "@/core/db/client";
import { isModuleEnabled } from "@/core/modules";
import { AcceptLegal } from "@/modules/customers/components/portal";
import { requirePortalCustomer } from "@/modules/customers/queries/portal";
import { PageHeader } from "@/ui";

export const metadata = {
  title: "Actualizamos los textos",
  robots: { index: false, follow: false },
};

/** Nueva aceptación de términos o privacidad, una sola vez, antes de seguir a la cuenta. */
export default async function AcceptPage() {
  const { customer } = await requirePortalCustomer({ skipAcceptance: true });
  if (!(await isModuleEnabled("consents"))) redirect("/cuenta");
  const pending = await pendingAcceptances(getDb(), customer.id);
  if (pending.length === 0) redirect("/cuenta");
  return (
    <>
      <PageHeader
        title="Actualizamos los textos"
        description="Para seguir, leé y aceptá la versión nueva."
      />
      <AcceptLegal
        items={pending.map((version) => ({
          versionId: version.versionId,
          name: version.name,
          href: version.href,
        }))}
      />
    </>
  );
}
