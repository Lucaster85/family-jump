"use client";

import * as React from "react";
import { BottomSheet, LookupSelect, PinPad, type LookupItem } from "@/ui";
import { requestApprovalAction } from "../actions/operator-actions";

/**
 * "PIN en el momento" (`docs/15`, sección 6): para una acción que siempre lo pide, quien la aprueba
 * elige su nombre e ingresa su PIN en este puesto. Devuelve una aprobación de un solo uso, atada a esa
 * acción y a esos datos; la acción queda a nombre de quien ingresó el PIN. El único diálogo de PIN
 * del sistema: toda acción que lo pide usa este.
 */
export function ApprovalDialog({
  open,
  title,
  description,
  action,
  payload,
  onApproved,
  onCancel,
  kind = "confirm",
}: {
  /**
   * `confirm` (PIN en el momento: queda a nombre de quien lo ingresa) o `authorize` (autorización en el
   * momento: otra persona autoriza lo que hace quien opera, como un descuento por encima de su tope).
   */
  kind?: "confirm" | "authorize";
  open: boolean;
  title: string;
  description?: string;
  /** Nombre de la acción del servidor (el de `defineAction`). */
  action: string;
  /** Los mismos datos que después recibe la acción. */
  payload: unknown;
  onApproved: (approvalToken: string) => void | Promise<void>;
  onCancel: () => void;
}) {
  const uid = React.useId();
  const [approver, setApprover] = React.useState<LookupItem | null>(null);
  const [error, setError] = React.useState<string>();
  const [pending, setPending] = React.useState(false);

  async function submit(pin: string) {
    if (!approver || pending) return;
    setPending(true);
    setError(undefined);
    const result = await requestApprovalAction({
      action,
      payload,
      approverStaffMemberId: approver.id,
      pin,
      kind,
    });
    if (!result.ok) {
      setPending(false);
      setError(result.message);
      return;
    }
    await onApproved(result.data.token);
    setPending(false);
  }

  return (
    <BottomSheet
      open={open}
      onOpenChange={(value) => !value && !pending && onCancel()}
      title={title}
      description={description}
    >
      <div className="flex flex-col gap-4">
        <LookupSelect
          id={`${uid}-approver`}
          label="¿Quién aprueba?"
          lookupKey="staff-members"
          value={approver?.id ?? null}
          onChange={(_, item) => {
            setApprover(item);
            setError(undefined);
          }}
        />
        {approver ? (
          <PinPad
            onSubmit={(pin) => void submit(pin)}
            error={error}
            disabled={pending}
            submitLabel="Aprobar"
          />
        ) : null}
      </div>
    </BottomSheet>
  );
}
