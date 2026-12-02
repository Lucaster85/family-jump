import { listBillingProfiles } from "@/core/customers";
import { getDb } from "@/core/db/client";
import { PortalBilling } from "@/modules/customers/components/portal";
import { requirePortalCustomer } from "@/modules/customers/queries/portal";
import { PageHeader } from "@/ui";

export const metadata = { title: "Facturación", robots: { index: false, follow: false } };

export default async function MyBillingPage() {
  const { customer } = await requirePortalCustomer();
  const profiles = await listBillingProfiles(getDb(), { customerId: customer.id });
  return (
    <>
      <PageHeader
        title="Facturación"
        description="Si necesitás factura A (o B con tus datos), cargá tu CUIT y tu razón social."
      />
      <PortalBilling profiles={profiles} />
    </>
  );
}
