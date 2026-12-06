"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { Button, TextField } from "@/ui";
import { authClient } from "../auth-client";
import { authErrorMessage, rememberEmail } from "../messages";

export function SignInForm({
  recoveryAvailable,
  next = "/cuenta",
}: {
  recoveryAvailable: boolean;
  /** A dónde volver después de entrar (una dirección del sitio; por ejemplo, la reserva a medio hacer). */
  next?: string;
}) {
  const uid = React.useId();
  const router = useRouter();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | undefined>();
  const [pending, setPending] = React.useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError(undefined);
    const { error: failure } = await authClient.signIn.email({ email, password });
    if (failure) {
      if (failure.code === "EMAIL_NOT_VERIFIED") {
        rememberEmail(email);
        router.push("/verificar-email");
        return;
      }
      setError(authErrorMessage(failure));
      setPending(false);
      return;
    }
    router.push(next);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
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
        id={`${uid}-password`}
        label="Contraseña"
        type="password"
        autoComplete="current-password"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={error}
      />
      <Button type="submit" size="large" disabled={pending || !email || !password}>
        Ingresar
      </Button>
      {recoveryAvailable ? (
        <Link href="/recuperar-clave" className="text-center text-base font-medium text-brand">
          Olvidé mi contraseña
        </Link>
      ) : null}
    </form>
  );
}
