import { notFound, redirect } from "next/navigation";
import { businessDate, nowUtc } from "@/core/dates";
import { getCustomerDetail, listBillingProfiles } from "@/core/customers";
import { businessTimeZone } from "@/core/hours";
import { isId } from "@/core/ids";
import { BillingSection } from "@/modules/customers/components/billing-section";
import { CustomerSummary, FamilySection } from "@/modules/customers/components/customer-detail";
import { hasPermission, requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { PageHeader } from "@/ui";

export const metadata = { title: "Ficha del cliente" };

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export default async function CustomerDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: SearchParams;
}) {
  await requirePermission("customers.view");
  const { id } = await params;
  if (!isId(id)) notFound();
  const db = getActionRuntime().getDb();
  const today = businessDate(nowUtc(), await businessTimeZone(db));
  const detail = await getCustomerDetail(db, id, today);
  if (!detail) notFound();
  // Una ficha unida a otra lleva a la que quedó.
  if ("mergedIntoId" in detail) redirect(`/admin/clientes/${detail.mergedIntoId}?unida=1`);
  const merged = (await searchParams).unida === "1";
  const { customer, family } = detail;
  const [canEdit, billing] = await Promise.all([
    hasPermission("customers.edit"),
    listBillingProfiles(db, { customerId: customer.id }),
  ]);

  return (
    <>
      <PageHeader
        title={`${customer.firstName} ${customer.lastName}`}
        description="Ficha del cliente y su familia"
        helpTopic="la-ficha-del-cliente-y-su-familia"
      />
      {merged ? (
        <p role="status" className="mb-4 rounded-ui bg-blue-50 p-3 text-base text-blue-900">
          La ficha que buscabas se unió con esta.
        </p>
      ) : null}
      <div className="flex flex-col gap-6">
        <CustomerSummary
          canEdit={canEdit}
          customer={{
            id: customer.id,
            firstName: customer.firstName,
            lastName: customer.lastName,
            documentType: (customer.documentType ?? "dni") as "dni",
            documentNumber: customer.documentNumber ?? "",
            phone: customer.phone ?? "",
            email: customer.email ?? "",
            birthDate: customer.birthDate ?? "",
            notes: customer.notes ?? "",
            hasAccount: customer.userId !== null,
          }}
        />
        <FamilySection
          canEdit={canEdit}
          customerId={customer.id}
          customerLastName={customer.lastName}
          family={family}
        />
        <BillingSection owner={{ customerId: customer.id }} profiles={billing} canEdit={canEdit} />
      </div>
    </>
  );
}
