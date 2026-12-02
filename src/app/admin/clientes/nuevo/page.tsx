import { NewCustomerForm } from "@/modules/customers/components/new-customer-form";
import { requirePermission } from "@/modules/_shared/guard";
import { PageHeader } from "@/ui";

export const metadata = { title: "Nuevo cliente" };

export default async function NewCustomerPage() {
  await requirePermission("customers.edit");
  return (
    <>
      <PageHeader
        title="Nuevo cliente"
        description="El responsable y sus chicos, en un solo paso."
        helpTopic="buscar-y-cargar-un-cliente"
      />
      <NewCustomerForm />
    </>
  );
}
