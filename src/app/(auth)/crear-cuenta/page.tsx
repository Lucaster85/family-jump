import Link from "next/link";
import { notFound } from "next/navigation";
import { getBusinessName } from "@/modules/_shared/brand";
import { AuthFrame } from "@/ui";
import { GoogleButton } from "@/modules/customer-auth/components/google-button";
import { SignUpForm } from "@/modules/customer-auth/components/sign-up-form";
import { getAuthFlags } from "@/modules/customer-auth/queries/flags";

export const metadata = { title: "Crear cuenta" };

export default async function SignUpPage() {
  const flags = await getAuthFlags();
  // Sin servicio de email en producción, este camino no existe: solo queda Google (D14).
  if (!flags.emailAvailable) notFound();
  return (
    <AuthFrame title="Crear cuenta" brandName={await getBusinessName()}>
      {flags.googleAvailable ? <GoogleButton /> : null}
      {flags.googleAvailable ? (
        <p className="text-center text-sm text-muted-foreground">o con tu email</p>
      ) : null}
      <SignUpForm minPasswordLength={flags.minPasswordLength} />
      <p className="text-center text-base text-muted-foreground">
        ¿Ya tenés cuenta?{" "}
        <Link href="/ingresar" className="font-semibold text-brand">
          Ingresar
        </Link>
      </p>
    </AuthFrame>
  );
}
