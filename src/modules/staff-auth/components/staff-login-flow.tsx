"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { Button, Card, CardText, CardTitle, QrCode, TextField } from "@/ui";
import {
  changeInitialPasswordAction,
  confirmTwoFactorSetupAction,
  startTwoFactorSetupAction,
  staffLoginAction,
  verifyTwoFactorAction,
  type LoginStep,
} from "../actions/login-actions";

type Step = "credentials" | Exclude<LoginStep, "done"> | "backup_codes";

/** Ingreso del personal en pasos: contraseña → (cambiar la temporal) → (segundo factor). Sin botón de Google. */
export function StaffLoginFlow({ defaultPasswordMin }: { defaultPasswordMin: number }) {
  const router = useRouter();
  const uid = React.useId();
  const [step, setStep] = React.useState<Step>("credentials");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [code, setCode] = React.useState("");
  const [secret, setSecret] = React.useState<{ text: string; uri: string } | null>(null);
  const [backupCodes, setBackupCodes] = React.useState<string[]>([]);
  const [error, setError] = React.useState<string | undefined>();
  const [pending, setPending] = React.useState(false);

  const done = () => {
    router.push("/admin");
    router.refresh();
  };

  async function go(next: LoginStep) {
    setError(undefined);
    setCode("");
    if (next === "done") return done();
    if (next === "two_factor_setup") {
      const result = await startTwoFactorSetupAction({});
      if (!result.ok) return setError(result.message);
      setSecret({ text: result.data.secret, uri: result.data.uri });
    }
    setStep(next);
  }

  async function run(
    task: () => Promise<{ ok: boolean; message?: string; data?: unknown }>,
    then: (data: never) => Promise<void> | void,
  ) {
    if (pending) return;
    setPending(true);
    setError(undefined);
    const result = await task();
    setPending(false);
    if (!result.ok) return setError(result.message);
    await then(result.data as never);
  }

  if (step === "backup_codes") {
    return (
      <Card className="flex flex-col gap-3">
        <CardTitle>Guardá tus códigos de respaldo</CardTitle>
        <CardText>
          Si perdés el celular, cada código te deja entrar una vez. Se muestran{" "}
          <strong>una sola vez</strong>: anotalos en un lugar seguro.
        </CardText>
        <ul className="grid grid-cols-2 gap-2 font-mono text-base">
          {backupCodes.map((c) => (
            <li key={c} className="rounded-ui bg-muted px-3 py-2 text-center">
              {c}
            </li>
          ))}
        </ul>
        <Button size="large" onClick={done}>
          Ya los guardé, continuar
        </Button>
      </Card>
    );
  }

  if (step === "change_password") {
    return (
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void run(
            () => changeInitialPasswordAction({ newPassword }),
            (data: { step: LoginStep }) => go(data.step),
          );
        }}
      >
        <CardText>
          Ingresaste con una contraseña temporal. Elegí una propia para continuar.
        </CardText>
        <TextField
          id={`${uid}-new`}
          label="Contraseña nueva"
          type="password"
          autoComplete="new-password"
          required
          hint={`Al menos ${defaultPasswordMin} caracteres`}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          error={error}
        />
        <Button
          type="submit"
          size="large"
          disabled={pending || newPassword.length < defaultPasswordMin}
        >
          Cambiar contraseña
        </Button>
      </form>
    );
  }

  if (step === "two_factor_setup") {
    return (
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void run(
            () => confirmTwoFactorSetupAction({ code }),
            (data: { backupCodes: string[] }) => {
              setBackupCodes(data.backupCodes);
              setStep("backup_codes");
            },
          );
        }}
      >
        <CardTitle>Configurá el segundo factor</CardTitle>
        <CardText>
          Tu rol exige un segundo factor. En tu celular, abrí una aplicación de códigos (Google
          Authenticator, Authy, 1Password…) y escaneá este código. Si no podés escanearlo, cargá a
          mano la clave de abajo, sin espacios:
        </CardText>
        {secret ? (
          <>
            <p
              className="break-all rounded-ui bg-muted px-3 py-3 text-center font-mono text-lg"
              data-testid="totp-secret"
            >
              {secret.text}
            </p>
            <QrCode value={secret.uri} />
            <a className="text-center text-base font-medium text-brand" href={secret.uri}>
              Abrir en la aplicación de códigos
            </a>
          </>
        ) : null}
        <TextField
          id={`${uid}-code`}
          label="Código de 6 dígitos"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          required
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          error={error}
        />
        <Button type="submit" size="large" disabled={pending || code.length !== 6}>
          Confirmar
        </Button>
      </form>
    );
  }

  if (step === "two_factor") {
    return (
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void run(
            () => verifyTwoFactorAction({ code }),
            () => done(),
          );
        }}
      >
        <CardText>
          Ingresá el código de tu aplicación. Si perdiste el celular, usá un código de respaldo.
        </CardText>
        <TextField
          id={`${uid}-code`}
          label="Código"
          autoComplete="one-time-code"
          maxLength={12}
          required
          value={code}
          onChange={(e) => setCode(e.target.value)}
          error={error}
        />
        <Button type="submit" size="large" disabled={pending || code.length < 6}>
          Ingresar
        </Button>
      </form>
    );
  }

  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void run(
          () => staffLoginAction({ email, password }),
          (data: { step: LoginStep }) => go(data.step),
        );
      }}
    >
      <TextField
        id={`${uid}-email`}
        label="Email"
        type="email"
        autoComplete="username"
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
    </form>
  );
}
