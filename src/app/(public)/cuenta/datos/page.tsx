import { requirePortalCustomer } from "@/modules/customers/queries/portal";
import { MyDataForm } from "@/modules/customers/components/portal";
import { PageHeader } from "@/ui";

export const metadata = { title: "Mis datos", robots: { index: false, follow: false } };

export default async function MyDataPage() {
  const { customer } = await requirePortalCustomer();
  return (
    <>
      <PageHeader title="Mis datos" description="El email es el de tu cuenta." />
      <MyDataForm
        value={{
          firstName: customer.firstName,
          lastName: customer.lastName,
          documentType: (customer.documentType ?? "dni") as "dni",
          documentNumber: customer.documentNumber ?? "",
          phone: customer.phone ?? "",
          email: customer.email ?? "",
          birthDate: customer.birthDate ?? "",
          notes: customer.notes ?? "",
        }}
      />
    </>
  );
}
