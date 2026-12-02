"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import {
  BottomSheet,
  Button,
  Card,
  CardText,
  CardTitle,
  CheckboxField,
  EmptyState,
  StatusBadge,
  useToast,
} from "@/ui";
import {
  getConsentPdfUrlForStaffAction,
  startTabletSigningAction,
} from "../actions/signature-actions";

export interface SignatureView {
  id: string;
  documentName: string;
  versionNumber: number;
  signedAtText: string;
  channelText: string;
  covers: string[];
  anonymousCount: number;
  pdfStatus: string;
}

export interface SignableMember {
  participantId: string;
  name: string;
  /** Si ya está cubierto, no se marca por defecto. */
  covered: boolean;
}

/**
 * Consentimientos de la ficha (paso C4): las firmas del cliente con su PDF y, en un puesto con PIN,
 * "Firmar en esta tablet".
 */
export function ConsentsSection({
  customerId,
  signatures,
  members,
  canSignHere,
  signHint,
}: {
  customerId: string;
  signatures: SignatureView[];
  members: SignableMember[];
  /** Puesto del local con PIN, con permiso y un deslinde publicado. */
  canSignHere: boolean;
  /** Por qué no se puede firmar acá (se muestra en vez del botón). */
  signHint?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [choosing, setChoosing] = React.useState(false);
  const [selected, setSelected] = React.useState<string[]>([]);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string>();

  async function openPdf(signatureId: string) {
    const result = await getConsentPdfUrlForStaffAction({ signatureId });
    if (!result.ok) {
      toast.show(result.message, "error");
      return;
    }
    window.open(result.data.url, "_blank", "noopener");
  }

  async function start() {
    if (pending || selected.length === 0) return;
    setPending(true);
    setError(undefined);
    const result = await startTabletSigningAction({ customerId, participantIds: selected });
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.push(result.data.redirectTo);
  }

  return (
    <section className="flex flex-col gap-3" aria-labelledby={`${uid}-title`}>
      <h2 id={`${uid}-title`} className="text-lg font-semibold">
        Consentimientos
      </h2>
      {canSignHere && members.length > 0 ? (
        <Button
          className="self-start"
          onClick={() => {
            setError(undefined);
            setSelected(members.filter((m) => !m.covered).map((m) => m.participantId));
            setChoosing(true);
          }}
        >
          Firmar en esta tablet
        </Button>
      ) : signHint ? (
        <CardText className="text-sm">{signHint}</CardText>
      ) : null}
      {signatures.length === 0 ? (
        <EmptyState title="Todavía no firmó nada" />
      ) : (
        <ul className="flex flex-col gap-3">
          {signatures.map((signature) => (
            <li key={signature.id}>
              <Card className="flex flex-col gap-1">
                <CardTitle>
                  {signature.documentName} · versión {signature.versionNumber}
                </CardTitle>
                <CardText className="text-sm">
                  {signature.signedAtText} · {signature.channelText}
                </CardText>
                {signature.covers.length > 0 || signature.anonymousCount > 0 ? (
                  <CardText className="text-sm">
                    Cubre a:{" "}
                    {[
                      ...signature.covers,
                      ...(signature.anonymousCount > 0
                        ? [`${signature.anonymousCount} sin identificar`]
                        : []),
                    ].join(", ")}
                  </CardText>
                ) : null}
                {signature.pdfStatus === "ready" ? (
                  <Button
                    variant="outline"
                    className="self-start"
                    onClick={() => void openPdf(signature.id)}
                  >
                    Ver PDF
                  </Button>
                ) : signature.pdfStatus === "pending" ? (
                  <StatusBadge tone="info" className="self-start">
                    Generando el PDF
                  </StatusBadge>
                ) : signature.pdfStatus === "failed" ? (
                  <StatusBadge tone="danger" className="self-start">
                    No se pudo generar el PDF
                  </StatusBadge>
                ) : null}
              </Card>
            </li>
          ))}
        </ul>
      )}
      <BottomSheet
        open={choosing}
        onOpenChange={(open) => !open && !pending && setChoosing(false)}
        title="¿A quién cubre la firma?"
        description="Después de tocar Continuar, pasale la tablet al responsable. Al terminar, la tablet vuelve a pedir el PIN."
        footer={
          <Button disabled={pending || selected.length === 0} onClick={() => void start()}>
            Continuar
          </Button>
        }
      >
        <div className="flex flex-col gap-2">
          {members.map((member) => (
            <CheckboxField
              key={member.participantId}
              id={`${uid}-m-${member.participantId}`}
              label={member.name}
              hint={member.covered ? "Ya tiene la firma al día" : undefined}
              checked={selected.includes(member.participantId)}
              onCheckedChange={(checked) =>
                setSelected((list) =>
                  checked
                    ? [...list, member.participantId]
                    : list.filter((value) => value !== member.participantId),
                )
              }
            />
          ))}
          {error ? (
            <p role="alert" className="text-base font-medium text-danger">
              {error}
            </p>
          ) : null}
        </div>
      </BottomSheet>
    </section>
  );
}
