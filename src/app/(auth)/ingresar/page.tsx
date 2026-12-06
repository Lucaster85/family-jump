import Link from "next/link";
import { getBusinessName } from "@/modules/_shared/brand";
import { AuthFrame } from "@/ui";
import { GoogleButton } from "@/modules/customer-auth/components/google-button";
import { SignInForm } from "@/modules/customer-auth/components/sign-in-form";
import { getAuthFlags } from "@/modules/customer-auth/queries/flags";

export const metadata = { title: "Ingresar" };

/** Solo direcciones del propio sitio (nunca a otro dominio): por ejemplo, `/reservar`. */
function safeNext(value: string | undefined): string {
  return value && /^\/[a-z0-9/_-]*$/i.test(value) && !value.startsWith("//") ? value : "/cuenta";
}

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ volver?: string }>;
}) {
  const flags = await getAuthFlags();
  const next = safeNext((await searchParams).volver);
  return (
    <AuthFrame title="Ingresar" brandName={await getBusinessName()}>
      {flags.googleAvailable ? <GoogleButton next={next} /> : null}
      {flags.googleAvailable && flags.emailAvailable ? (
        <p className="text-center text-sm text-muted-foreground">o con tu email</p>
      ) : null}
      {flags.emailAvailable ? <SignInForm recoveryAvailable next={next} /> : null}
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
