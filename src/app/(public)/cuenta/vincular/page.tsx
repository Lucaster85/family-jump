import { LinkAccount } from "@/modules/customers/components/portal";
import { requirePortalCustomer } from "@/modules/customers/queries/portal";
import { PageHeader } from "@/ui";

export const metadata = { title: "¿Ya eras cliente?", robots: { index: false, follow: false } };

/**
 * Traer los datos que ya existían. La pantalla es siempre la misma, haya o no datos con ese documento:
 * no confirma si un documento existe ni a quién pertenece (`docs/14`, sección 2.2).
 */
export default async function LinkAccountPage() {
  const { customer } = await requirePortalCustomer();
  return (
    <>
      <PageHeader title="¿Ya eras cliente?" />
      <LinkAccount
        documentHint={
          customer.documentNumber ? `el documento ${customer.documentNumber}` : "tu documento"
        }
      />
    </>
  );
}
