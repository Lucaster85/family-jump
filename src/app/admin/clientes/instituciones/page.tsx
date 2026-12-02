import { notFound } from "next/navigation";
import { listOrganizations } from "@/core/customers";
import { isModuleEnabled } from "@/core/modules";
import { OrganizationsManager } from "@/modules/customers/components/organizations";
import { hasPermission, requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { PageHeader } from "@/ui";

export const metadata = { title: "Instituciones" };

export default async function OrganizationsPage() {
  await requirePermission("customers.view");
  if (!(await isModuleEnabled("groups"))) notFound();
  const [items, canEdit] = await Promise.all([
    listOrganizations(getActionRuntime().getDb()),
    hasPermission("customers.edit"),
  ]);
  return (
    <>
      <PageHeader
        title="Instituciones"
        description="Escuelas, empresas y grupos que vienen en contingente."
        helpTopic="instituciones-y-datos-de-facturacion"
      />
      <OrganizationsManager items={items} canEdit={canEdit} />
    </>
  );
}
