import { notFound } from "next/navigation";
import { getBusinessName } from "@/modules/_shared/brand";
import { AuthFrame } from "@/ui";
import { VerifyEmailForm } from "@/modules/customer-auth/components/verify-email-form";
import { getAuthFlags } from "@/modules/customer-auth/queries/flags";

export const metadata = { title: "Verificar email" };

export default async function VerifyEmailPage() {
  const flags = await getAuthFlags();
  if (!flags.emailAvailable) notFound();
  return (
    <AuthFrame title="Verificá tu email" brandName={await getBusinessName()}>
      <VerifyEmailForm />
    </AuthFrame>
  );
}
