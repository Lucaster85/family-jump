"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { Button, TextField, useToast } from "@/ui";
import { authClient } from "../auth-client";
import { authErrorMessage, recalledEmail } from "../messages";

export function VerifyEmailForm() {
  const uid = React.useId();
  const router = useRouter();
  const toast = useToast();
  // El email recordado vive en sessionStorage (no va en la dirección): se lee sin pasar por un efecto.
  const remembered = React.useSyncExternalStore(
    () => () => {},
    recalledEmail,
    () => "",
  );
  const [typedEmail, setEmail] = React.useState<string | null>(null);
  const email = typedEmail ?? remembered;
  const [code, setCode] = React.useState("");
  const [error, setError] = React.useState<string | undefined>();
  const [pending, setPending] = React.useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError(undefined);
    const { error: failure } = await authClient.emailOtp.verifyEmail({ email, otp: code });
    if (failure) {
      setError(authErrorMessage(failure));
      setPending(false);
      return;
    }
    router.push("/cuenta");
  }

  async function resend() {
    if (!email) return;
    const { error: failure } = await authClient.emailOtp.sendVerificationOtp({
      email,
      type: "email-verification",
    });
    if (failure) setError(authErrorMessage(failure));
    else toast.show("Si el email es correcto, te mandamos un código nuevo.", "success");
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <p className="text-base text-muted-foreground">
        Te enviamos un código de 6 dígitos a tu email. Vale 10 minutos.
      </p>
      <TextField
        id={`${uid}-email`}
        label="Email"
        type="email"
        autoComplete="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <TextField
        id={`${uid}-code`}
        label="Código"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        required
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
        error={error}
      />
      <Button type="submit" size="large" disabled={pending || code.length !== 6 || !email}>
        Verificar
      </Button>
      <Button type="button" variant="ghost" onClick={resend} disabled={!email}>
        Reenviar el código
      </Button>
    </form>
  );
}
