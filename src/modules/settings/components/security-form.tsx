"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { Button, Card, CardText, CardTitle, TextField, useToast } from "@/ui";
import { saveSecurityAction } from "../actions/settings-actions";

type Security = Parameters<typeof saveSecurityAction>[0];

const FIELDS: { key: keyof Security; label: string; hint?: string }[] = [
  { key: "pinMinLength", label: "PIN: mínimo de dígitos" },
  { key: "pinMaxLength", label: "PIN: máximo de dígitos" },
  { key: "pinMaxFailedAttempts", label: "PIN: intentos fallidos antes de bloquear a la persona" },
  { key: "pinLockMinutes", label: "PIN: minutos de bloqueo de la persona" },
  { key: "stationMaxFailedAttempts", label: "Puesto: intentos fallidos antes de bloquearlo" },
  { key: "stationWindowMinutes", label: "Puesto: ventana de esos intentos (minutos)" },
  { key: "stationLockMinutes", label: "Puesto: minutos de bloqueo" },
  { key: "operatorIdleMinutes", label: "Operador: minutos sin uso antes de cerrarse" },
  { key: "sessionHours", label: "Sesión con contraseña: horas de duración" },
  { key: "sessionIdleMinutes", label: "Sesión con contraseña: minutos sin uso antes de cerrarse" },
  { key: "passwordMinLength", label: "Contraseña: mínimo de caracteres" },
];

/** Los valores de seguridad de la instalación (PIN, bloqueos, sesiones y contraseñas). */
export function SecurityForm({ initial }: { initial: Security }) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [values, setValues] = React.useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(initial).map(([k, v]) => [k, String(v)])),
  );
  const [error, setError] = React.useState<string | undefined>();
  const [pending, setPending] = React.useState(false);

  async function save() {
    if (pending) return;
    setPending(true);
    setError(undefined);
    const result = await saveSecurityAction(
      Object.fromEntries(Object.entries(values).map(([k, v]) => [k, Number(v)])) as Security,
    );
    setPending(false);
    if (!result.ok) return setError(result.message);
    toast.show("Seguridad guardada", "success");
    router.refresh();
  }

  return (
    <Card className="flex flex-col gap-3">
      <CardTitle>Seguridad</CardTitle>
      <CardText>Los cambios valen desde el pedido siguiente.</CardText>
      {FIELDS.map((field) => (
        <TextField
          key={field.key}
          id={`${uid}-${field.key}`}
          label={field.label}
          inputMode="numeric"
          value={values[field.key] ?? ""}
          onChange={(e) => setValues({ ...values, [field.key]: e.target.value.replace(/\D/g, "") })}
        />
      ))}
      {error ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}
      <Button disabled={pending} onClick={save}>
        Guardar seguridad
      </Button>
    </Card>
  );
}
