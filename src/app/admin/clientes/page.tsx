import Link from "next/link";
import { searchCustomers } from "@/core/customers";
import { CustomerList } from "@/modules/customers/components/customer-list";
import { CustomerSearch } from "@/modules/customers/components/customer-search";
import { hasPermission, requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { PageHeader, icons } from "@/ui";

export const metadata = { title: "Clientes" };

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function CustomersPage({ searchParams }: { searchParams: SearchParams }) {
  await requirePermission("customers.view");
  const query = (one((await searchParams).buscar) ?? "").slice(0, 100);
  const [rows, canEdit] = await Promise.all([
    searchCustomers(getActionRuntime().getDb(), query),
    hasPermission("customers.edit"),
  ]);
  return (
    <>
      <PageHeader
        title="Clientes"
        description="Buscá por nombre, documento, teléfono o email. Sin buscar, ves los últimos que se tocaron."
        helpTopic="buscar-y-cargar-un-cliente"
        action={
          canEdit ? (
            <Link
              href="/admin/clientes/nuevo"
              className="inline-flex min-h-11 items-center gap-2 rounded-ui bg-brand px-4 font-medium text-brand-foreground hover:opacity-90"
            >
              <icons.Plus className="size-5" aria-hidden /> Nuevo cliente
            </Link>
          ) : undefined
        }
      />
      <div className="flex flex-col gap-4">
        <CustomerSearch initial={query} />
        <CustomerList items={rows} searching={Boolean(query.trim())} />
      </div>
    </>
  );
}
