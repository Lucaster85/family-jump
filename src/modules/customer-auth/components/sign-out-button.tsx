"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { Button } from "@/ui";
import { authClient } from "../auth-client";

export function SignOutButton() {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  return (
    <Button
      variant="outline"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        await authClient.signOut();
        router.push("/ingresar");
      }}
    >
      Cerrar sesión
    </Button>
  );
}
