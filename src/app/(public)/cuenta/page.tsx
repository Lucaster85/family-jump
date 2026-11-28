import { redirect } from "next/navigation";
import { Card, CardText, CardTitle, PageHeader } from "@/ui";
import { SignOutButton } from "@/modules/customer-auth/components/sign-out-button";
import { getCustomerSession } from "@/modules/customer-auth/queries/session";

export const metadata = { title: "Mi cuenta" };

// Cuenta provisoria: nombre, email y cerrar sesión. El portal real llega en la etapa 2.
export default async function AccountPage() {
  const session = await getCustomerSession();
  if (!session) redirect("/ingresar");
  return (
    <>
      <PageHeader title="Mi cuenta" action={<SignOutButton />} />
      <Card className="flex flex-col gap-1">
        <CardTitle>{session.name}</CardTitle>
        <CardText>{session.email}</CardText>
      </Card>
    </>
  );
}
