"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { Button, Card, CardText, CardTitle, SwitchField, TextField, useToast } from "@/ui";
import { savePlatformAction } from "../actions/settings-actions";

/** Módulos prendidos y tema de la instalación (solo superadmin). */
export function PlatformForm({
  modules,
  enabled,
  theme,
  turnstileSiteKey,
  captchaSecretConfigured,
}: {
  modules: { key: string; name: string; description: string }[];
  enabled: string[];
  theme: string;
  turnstileSiteKey: string;
  /** ¿Está `TURNSTILE_SECRET_KEY` en el servidor? */
  captchaSecretConfigured: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [on, setOn] = React.useState(new Set(enabled));
  const [themeName, setThemeName] = React.useState(theme);
  const [siteKey, setSiteKey] = React.useState(turnstileSiteKey);
  const [error, setError] = React.useState<string | undefined>();
  const [pending, setPending] = React.useState(false);

  async function save() {
    if (pending) return;
    setPending(true);
    setError(undefined);
    const result = await savePlatformAction({
      modules: [...on],
      theme: themeName,
      turnstileSiteKey: siteKey,
    });
    setPending(false);
    if (!result.ok) return setError(result.message);
    toast.show("Plataforma guardada", "success");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-3">
        <CardTitle>Módulos prendidos</CardTitle>
        <CardText>
          Un módulo apagado oculta sus pantallas, menús y tareas; sus tablas existen igual.
        </CardText>
        {modules.map((module) => (
          <SwitchField
            key={module.key}
            id={`${uid}-${module.key}`}
            label={module.name}
            hint={module.description}
            checked={on.has(module.key)}
            onCheckedChange={(checked) =>
              setOn((current) => {
                const next = new Set(current);
                if (checked) next.add(module.key);
                else next.delete(module.key);
                return next;
              })
            }
          />
        ))}
      </Card>
      <Card className="flex flex-col gap-3">
        <CardTitle>Tema</CardTitle>
        <TextField
          id={`${uid}-theme`}
          label="Nombre del tema"
          value={themeName}
          onChange={(e) => setThemeName(e.target.value)}
        />
      </Card>
      <Card className="flex flex-col gap-3">
        <CardTitle>Protección contra robots</CardTitle>
        <CardText>
          Los formularios públicos de la web (como el de consulta) usan Cloudflare Turnstile. Sin
          las dos claves, esos formularios no se muestran.
        </CardText>
        <TextField
          id={`${uid}-turnstile`}
          label="Clave pública de Turnstile"
          value={siteKey}
          onChange={(e) => setSiteKey(e.target.value)}
          hint={
            captchaSecretConfigured
              ? "La clave secreta (TURNSTILE_SECRET_KEY) ya está en el servidor."
              : "Falta la clave secreta: va en la variable TURNSTILE_SECRET_KEY del servidor, no acá."
          }
        />
      </Card>
      {error ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}
      <Button disabled={pending} onClick={save}>
        Guardar
      </Button>
    </div>
  );
}
