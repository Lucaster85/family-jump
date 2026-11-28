"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { Button, TextField } from "@/ui";
import { authClient } from "../auth-client";
import { authErrorMessage, rememberEmail } from "../messages";

export function SignUpForm({ minPasswordLength }: { minPasswordLength: number }) {
  const uid = React.useId();
  const router = useRouter();
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | undefined>();
  const [pending, setPending] = React.useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    if (password.length < minPasswordLength) {
      setError(`La contraseña tiene que tener al menos ${minPasswordLength} caracteres.`);
      return;
    }
    setPending(true);
    setError(undefined);
    const { error: failure } = await authClient.signUp.email({
      name: name.trim(),
      email,
      password,
    });
    if (failure) {
      setError(authErrorMessage(failure));
      setPending(false);
      return;
    }
    rememberEmail(email);
    router.push("/verificar-email");
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <TextField
        id={`${uid}-name`}
        label="Nombre"
        autoComplete="name"
        required
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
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
        autoComplete="new-password"
        required
        hint={`Al menos ${minPasswordLength} caracteres`}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={error}
      />
      <Button type="submit" size="large" disabled={pending || !name.trim() || !email || !password}>
        Crear cuenta
      </Button>
    </form>
  );
}
