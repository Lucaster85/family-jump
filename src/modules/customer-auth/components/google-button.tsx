"use client";

import * as React from "react";
import { Button } from "@/ui";
import { authClient } from "../auth-client";

/** "Continuar con Google": un toque. Es el botón principal del ingreso de clientes. */
export function GoogleButton({ next = "/cuenta" }: { next?: string } = {}) {
  const [pending, setPending] = React.useState(false);
  return (
    <Button
      size="large"
      className="w-full"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        await authClient.signIn.social({ provider: "google", callbackURL: next });
        setPending(false);
      }}
    >
      Continuar con Google
    </Button>
  );
}
