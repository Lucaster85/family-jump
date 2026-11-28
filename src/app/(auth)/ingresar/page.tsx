import Link from "next/link";
import { getBusinessName } from "@/modules/_shared/brand";
import { AuthFrame } from "@/ui";
import { GoogleButton } from "@/modules/customer-auth/components/google-button";
import { SignInForm } from "@/modules/customer-auth/components/sign-in-form";
import { getAuthFlags } from "@/modules/customer-auth/queries/flags";

export const metadata = { title: "Ingresar" };

export default async function SignInPage() {
  const flags = await getAuthFlags();
  return (
    <AuthFrame title="Ingresar" brandName={await getBusinessName()}>
      {flags.googleAvailable ? <GoogleButton /> : null}
      {flags.googleAvailable && flags.emailAvailable ? (
        <p className="text-center text-sm text-muted-foreground">o con tu email</p>
      ) : null}
      {flags.emailAvailable ? <SignInForm recoveryAvailable /> : null}
      {!flags.googleAvailable && !flags.emailAvailable ? (
        <p role="status" className="text-center text-base text-muted-foreground">
          El ingreso no está disponible por el momento.
        </p>
      ) : null}
      {flags.emailAvailable ? (
        <p className="text-center text-base text-muted-foreground">
          ¿No tenés cuenta?{" "}
          <Link href="/crear-cuenta" className="font-semibold text-brand">
            Crear cuenta
          </Link>
        </p>
      ) : null}
    </AuthFrame>
  );
}
