import { currentMarketingChoices, marketingText } from "@/core/customers";
import { getDb } from "@/core/db/client";
import { getSetting } from "@/core/settings";
import { MyMarketing } from "@/modules/customers/components/portal";
import { requirePortalCustomer } from "@/modules/customers/queries/portal";
import { PageHeader } from "@/ui";

export const metadata = { title: "Comunicaciones", robots: { index: false, follow: false } };

export default async function MyMarketingPage() {
  const { customer } = await requirePortalCustomer();
  const [choices, identity] = await Promise.all([
    currentMarketingChoices(getDb(), customer.id),
    getSetting("business.identity"),
  ]);
  return (
    <>
      <PageHeader
        title="Comunicaciones"
        description="Elegí si querés recibir novedades y promociones. Lo podés cambiar cuando quieras."
      />
      <MyMarketing
        choices={choices}
        texts={{
          email: marketingText("email", identity.name),
          whatsapp: marketingText("whatsapp", identity.name),
        }}
      />
    </>
  );
}
