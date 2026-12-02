"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { ApprovalDialog } from "@/modules/staff-auth/components/approval-dialog";
import { Button, Card, CardText, CardTitle, ConfirmDialog, useToast } from "@/ui";
import { approveLinkRequestAction, rejectLinkRequestAction } from "../actions/customer-actions";

export interface LinkRequestView {
  id: string;
  accountEmail: string;
  whenText: string;
}

/**
 * Pedidos para vincular una cuenta web con esta ficha (paso C9). Recepción aprueba cuando la persona
 * muestra su documento; siempre con el PIN de quien aprueba, en un puesto del local.
 */
export function LinkRequestsSection({
  requests,
  atStation,
}: {
  requests: LinkRequestView[];
  atStation: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [approving, setApproving] = React.useState<LinkRequestView | null>(null);
  const [rejecting, setRejecting] = React.useState<LinkRequestView | null>(null);
  const [pending, setPending] = React.useState(false);

  if (requests.length === 0) return null;
  return (
    <section className="flex flex-col gap-3" aria-label="Pedidos de vínculo de cuenta web">
      {requests.map((request) => (
        <Card key={request.id} className="flex flex-col gap-2 border-blue-300 bg-blue-50">
          <CardTitle>Pedido para vincular una cuenta web</CardTitle>
          <CardText>
            {request.accountEmail}, del {request.whenText}
          </CardText>
          <CardText className="text-sm">
            Aprobalo solo si la persona está acá y te mostró su documento: va a ver los datos y los
            chicos de esta ficha.
          </CardText>
          <div className="flex flex-wrap gap-2">
            {atStation ? (
              <Button onClick={() => setApproving(request)}>Aprobar (mostró su documento)</Button>
            ) : (
              <CardText className="text-sm font-medium">
                Se aprueba desde un puesto del local, con PIN.
              </CardText>
            )}
            <Button variant="ghost" onClick={() => setRejecting(request)}>
              Rechazar
            </Button>
          </div>
        </Card>
      ))}
      <ApprovalDialog
        open={approving !== null}
        title="Aprobar el vínculo"
        description="Ingresá tu PIN: el vínculo queda a tu nombre."
        action="customers.approveLink"
        payload={{ requestId: approving?.id }}
        onCancel={() => setApproving(null)}
        onApproved={async (approvalToken) => {
          const result = await approveLinkRequestAction(
            { requestId: approving!.id },
            { approvalToken },
          );
          setApproving(null);
          if (!result.ok) {
            toast.show(result.message, "error");
            return;
          }
          toast.show("Cuenta vinculada", "success");
          router.refresh();
        }}
      />
      <ConfirmDialog
        open={rejecting !== null}
        title="Rechazar el pedido"
        message="La cuenta web no va a ver los datos de esta ficha."
        confirmLabel="Rechazar"
        pending={pending}
        onCancel={() => setRejecting(null)}
        onConfirm={async () => {
          setPending(true);
          const result = await rejectLinkRequestAction({ requestId: rejecting!.id });
          setPending(false);
          setRejecting(null);
          if (!result.ok) toast.show(result.message, "error");
          else {
            toast.show("Pedido rechazado", "success");
            router.refresh();
          }
        }}
      />
    </section>
  );
}
