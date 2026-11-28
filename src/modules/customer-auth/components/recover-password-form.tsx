"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { Button, TextField, useToast } from "@/ui";
import { authClient } from "../auth-client";
import { authErrorMessage } from "../messages";

export function RecoverPasswordForm({ minPasswordLength }: { minPasswordLength: number }) {
  const uid = React.useId();
  const router = useRouter();
  const toast = useToast();
  const [step, setStep] = React.useState<"request" | "reset">("request");
  const [email, setEmail] = React.useState("");
  const [code, setCode] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | undefined>();
  const [pending, setPending] = React.useState(false);

  async function request(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError(undefined);
    // El mensaje es siempre el mismo, exista o no la cuenta.
    await authClient.emailOtp.requestPasswordReset({ email });
    setPending(false);
    setStep("reset");
  }

  async function reset(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    if (password.length < minPasswordLength) {
      setError(`La contraseña tiene que tener al menos ${minPasswordLength} caracteres.`);
      return;
    }
    setPending(true);
    setError(undefined);
    const { error: failure } = await authClient.emailOtp.resetPassword({
      email,
      otp: code,
      password,
    });
    if (failure) {
      setError(authErrorMessage(failure));
      setPending(false);
      return;
    }
    toast.show("Listo, ya podés ingresar con tu contraseña nueva.", "success");
    router.push("/ingresar");
  }

  if (step === "request") {
    return (
      <form onSubmit={request} className="flex flex-col gap-4" noValidate>
        <p className="text-base text-muted-foreground">
          Ingresá tu email y te mandamos un código para elegir una contraseña nueva.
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
        <Button type="submit" size="large" disabled={pending || !email}>
          Enviar código
        </Button>
      </form>
    );
  }

  return (
    <form onSubmit={reset} className="flex flex-col gap-4" noValidate>
      <p role="status" className="text-base text-muted-foreground">
        Si encontramos tu cuenta, te enviamos un código al email. Ingresalo con tu contraseña nueva.
      </p>
      <TextField
        id={`${uid}-code`}
        label="Código"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        required
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
      />
      <TextField
        id={`${uid}-password`}
        label="Contraseña nueva"
        type="password"
        autoComplete="new-password"
        required
        hint={`Al menos ${minPasswordLength} caracteres`}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={error}
      />
      <Button type="submit" size="large" disabled={pending || code.length !== 6 || !password}>
        Cambiar contraseña
      </Button>
    </form>
  );
}
