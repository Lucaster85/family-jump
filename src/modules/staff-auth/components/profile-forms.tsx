"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { Button, Card, CardText, CardTitle, TextField, useToast } from "@/ui";
import { changeMyPasswordAction } from "../actions/login-actions";
import { setMyPinAction } from "../actions/staff-security-actions";

/** Mi perfil: cambiar contraseña y fijar el PIN. */
export function ProfileForms({
  canSetPin,
  hasPin,
  hasTwoFactor,
  twoFactorRequired,
}: {
  canSetPin: boolean;
  hasPin: boolean;
  hasTwoFactor: boolean;
  twoFactorRequired: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [current, setCurrent] = React.useState("");
  const [next, setNext] = React.useState("");
  const [pin, setPin] = React.useState("");
  const [passwordError, setPasswordError] = React.useState<string | undefined>();
  const [pinError, setPinError] = React.useState<string | undefined>();
  const [pending, setPending] = React.useState(false);

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-3">
        <CardTitle>Cambiar mi contraseña</CardTitle>
        <TextField
          id={`${uid}-cur`}
          label="Contraseña actual"
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
        />
        <TextField
          id={`${uid}-new`}
          label="Contraseña nueva"
          type="password"
          autoComplete="new-password"
          value={next}
          onChange={(e) => setNext(e.target.value)}
          error={passwordError}
        />
        <Button
          disabled={pending || !current || !next}
          onClick={async () => {
            setPending(true);
            setPasswordError(undefined);
            const result = await changeMyPasswordAction({
              currentPassword: current,
              newPassword: next,
            });
            setPending(false);
            if (!result.ok) return setPasswordError(result.message);
            toast.show("Contraseña cambiada. Ingresá de nuevo.", "success");
            router.push("/admin/ingresar");
            router.refresh();
          }}
        >
          Cambiar contraseña
        </Button>
      </Card>
      {canSetPin ? (
        <Card className="flex flex-col gap-3">
          <CardTitle>Mi PIN</CardTitle>
          <CardText>
            {hasPin ? "Ya tenés un PIN. Podés cambiarlo." : "Todavía no tenés PIN."} Sirve para
            operar en la tablet o la computadora del local. De 4 a 6 números, sin repetidos ni
            secuencias.
          </CardText>
          <TextField
            id={`${uid}-pin`}
            label="PIN nuevo"
            inputMode="numeric"
            maxLength={6}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            error={pinError}
          />
          <Button
            disabled={pending || pin.length < 4}
            onClick={async () => {
              setPending(true);
              setPinError(undefined);
              const result = await setMyPinAction({ pin });
              setPending(false);
              if (!result.ok) return setPinError(result.message);
              setPin("");
              toast.show("PIN guardado", "success");
              router.refresh();
            }}
          >
            Guardar PIN
          </Button>
        </Card>
      ) : null}
      <Card className="flex flex-col gap-1">
        <CardTitle>Segundo factor</CardTitle>
        <CardText>
          {hasTwoFactor
            ? "Activado: ingresás con un código de tu aplicación."
            : twoFactorRequired
              ? "Se configura la próxima vez que ingreses."
              : "Tu rol no lo exige."}
        </CardText>
      </Card>
    </div>
  );
}
