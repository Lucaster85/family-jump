"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { Button } from "@/ui";
import { staffLogoutAction } from "../actions/login-actions";

/** Cerrar sesión; en un puesto, "Cambiar de operador". */
export function LogoutButton({ label, redirectTo }: { label: string; redirectTo: string }) {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  return (
    <Button
      variant="outline"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        await staffLogoutAction({});
        router.push(redirectTo);
        router.refresh();
      }}
    >
      {label}
    </Button>
  );
}
