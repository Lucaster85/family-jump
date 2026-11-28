import { notFound } from "next/navigation";
import { getBusinessName } from "@/modules/_shared/brand";
import { AuthFrame } from "@/ui";
import { RecoverPasswordForm } from "@/modules/customer-auth/components/recover-password-form";
import { getAuthFlags } from "@/modules/customer-auth/queries/flags";

export const metadata = { title: "Recuperar contraseña" };

export default async function RecoverPasswordPage() {
  const flags = await getAuthFlags();
  // Sin servicio de email en producción no hay recuperación por email (D14).
  if (!flags.emailAvailable) notFound();
  return (
    <AuthFrame title="Recuperar contraseña" brandName={await getBusinessName()}>
      <RecoverPasswordForm minPasswordLength={flags.minPasswordLength} />
    </AuthFrame>
  );
}
