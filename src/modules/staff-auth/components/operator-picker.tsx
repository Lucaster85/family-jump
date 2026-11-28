"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { Button, Card, CardTitle, EmptyState, PinPad } from "@/ui";
import { selectOperatorAction } from "../actions/operator-actions";

/** Sin operador activo: solo se ve la pantalla para elegir quién opera. Se toca el nombre y se ingresa el PIN. */
export function OperatorPicker({ operators }: { operators: { id: string; name: string }[] }) {
  const router = useRouter();
  const [chosen, setChosen] = React.useState<{ id: string; name: string } | null>(null);
  const [error, setError] = React.useState<string | undefined>();
  const [pending, setPending] = React.useState(false);

  if (chosen) {
    return (
      <div className="flex flex-col items-center gap-4">
        <CardTitle>{chosen.name}</CardTitle>
        <PinPad
          error={error}
          disabled={pending}
          onSubmit={async (pin) => {
            setPending(true);
            const result = await selectOperatorAction({ staffMemberId: chosen.id, pin });
            setPending(false);
            if (!result.ok) return setError(result.message);
            router.push("/admin");
            router.refresh();
          }}
        />
        <Button
          variant="ghost"
          onClick={() => {
            setChosen(null);
            setError(undefined);
          }}
        >
          Elegir a otra persona
        </Button>
      </div>
    );
  }
  if (operators.length === 0)
    return (
      <EmptyState
        title="Nadie puede operar acá todavía"
        description="Hace falta que haya personas de esta sede con un PIN fijado."
      />
    );
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {operators.map((operator) => (
        <li key={operator.id}>
          <button type="button" className="w-full" onClick={() => setChosen(operator)}>
            <Card className="flex min-h-16 items-center justify-center text-lg font-semibold">
              {operator.name}
            </Card>
          </button>
        </li>
      ))}
    </ul>
  );
}
