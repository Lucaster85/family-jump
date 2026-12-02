import { notFound } from "next/navigation";
import { formatCuit, getOrganizationDetail } from "@/core/customers";
import { isId } from "@/core/ids";
import { isModuleEnabled } from "@/core/modules";
import { BillingSection } from "@/modules/customers/components/billing-section";
import { OrganizationSummary } from "@/modules/customers/components/organizations";
import { hasPermission, requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { PageHeader } from "@/ui";

export const metadata = { title: "Institución" };

export default async function OrganizationPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("customers.view");
  if (!(await isModuleEnabled("groups"))) notFound();
  const { id } = await params;
  if (!isId(id)) notFound();
  const detail = await getOrganizationDetail(getActionRuntime().getDb(), id);
  if (!detail) notFound();
  const canEdit = await hasPermission("customers.edit");
  const { organization } = detail;
  return (
    <>
      <PageHeader
        title={organization.name}
        description="Institución"
        helpTopic="instituciones-y-datos-de-facturacion"
      />
      <div className="flex flex-col gap-6">
        <OrganizationSummary
          id={organization.id}
          canEdit={canEdit}
          value={{
            name: organization.name,
            kind: organization.kind as "school",
            taxId: organization.taxId ? formatCuit(organization.taxId) : "",
            contactName: organization.contactName ?? "",
            contactEmail: organization.contactEmail ?? "",
            contactPhone: organization.contactPhone ?? "",
            responsibleCustomerId: organization.responsibleCustomerId,
            responsibleLabel: detail.responsibleLabel ?? "",
            notes: organization.notes ?? "",
          }}
        />
        <BillingSection
          owner={{ organizationId: organization.id }}
          profiles={detail.billing}
          canEdit={canEdit}
        />
      </div>
    </>
  );
}
