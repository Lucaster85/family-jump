"use client";

import Link from "next/link";
import * as React from "react";
import { DOCUMENT_TYPES, DOCUMENT_TYPE_LABELS } from "@/core/customers/normalize";
import {
  Button,
  Card,
  CardText,
  CardTitle,
  CheckboxField,
  EmptyState,
  RichText,
  Select,
  SignaturePad,
  TextField,
} from "@/ui";
import { cancelTabletSigningAction, signOnTabletAction } from "../actions/signature-actions";

export interface SigningViewProps {
  documentName: string;
  versionNumber: number;
  content: string;
  signerName: string;
  needsDocument: boolean;
  covers: string[];
}

/** Formulario de firma: el texto, a quiénes cubre, "Leí y acepto", la firma y "Firmar". */
export function SigningForm({
  view,
  submit,
  onCancel,
  onDone,
}: {
  view: SigningViewProps;
  submit: (input: {
    signature: string;
    accepted: true;
    signerDocument?: { documentType: (typeof DOCUMENT_TYPES)[number]; documentNumber: string };
  }) => Promise<{ ok: boolean; message?: string; fieldErrors?: Record<string, string[]> }>;
  onCancel?: () => void;
  onDone: () => void;
}) {
  const uid = React.useId();
  const [accepted, setAccepted] = React.useState(false);
  const [signature, setSignature] = React.useState<string | null>(null);
  const [documentType, setDocumentType] = React.useState<(typeof DOCUMENT_TYPES)[number]>("dni");
  const [documentNumber, setDocumentNumber] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string>();

  async function sign() {
    if (!signature || !accepted || pending) return;
    setPending(true);
    setError(undefined);
    const result = await submit({
      signature,
      accepted: true,
      ...(view.needsDocument ? { signerDocument: { documentType, documentNumber } } : {}),
    });
    setPending(false);
    if (!result.ok) {
      setError(Object.values(result.fieldErrors ?? {})[0]?.[0] ?? result.message);
      return;
    }
    onDone();
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold text-foreground">{view.documentName}</h1>
        <p className="text-sm text-muted-foreground">Versión {view.versionNumber}</p>
      </div>
      <Card className="max-h-[50dvh] overflow-y-auto">
        <RichText>{view.content}</RichText>
      </Card>
      <Card className="flex flex-col gap-1">
        <CardTitle>Firma {view.signerName}</CardTitle>
        <CardText>
          {view.covers.length > 0 ? `Por: ${view.covers.join(", ")}` : "Por sí mismo"}
        </CardText>
      </Card>
      {view.needsDocument ? (
        <div className="grid grid-cols-[7rem_1fr] gap-2">
          <Select
            id={`${uid}-doc-type`}
            label="Tipo"
            value={documentType}
            options={DOCUMENT_TYPES.map((value) => ({ value, label: DOCUMENT_TYPE_LABELS[value] }))}
            onChange={(event) => setDocumentType(event.target.value as typeof documentType)}
          />
          <TextField
            id={`${uid}-doc`}
            label="Tu documento"
            inputMode={documentType === "dni" ? "numeric" : "text"}
            maxLength={30}
            value={documentNumber}
            onChange={(event) => setDocumentNumber(event.target.value)}
          />
        </div>
      ) : null}
      <CheckboxField
        id={`${uid}-accept`}
        label="Leí y acepto"
        checked={accepted}
        onCheckedChange={setAccepted}
      />
      <SignaturePad id={`${uid}-pad`} onChange={setSignature} disabled={pending} />
      {error ? (
        <p role="alert" className="text-base font-medium text-danger">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          size="large"
          disabled={pending || !accepted || !signature || (view.needsDocument && !documentNumber)}
          onClick={() => void sign()}
        >
          Firmar
        </Button>
        {onCancel ? (
          <Button variant="ghost" disabled={pending} onClick={onCancel}>
            Cancelar
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/**
 * La firma en la tablet del local, con su pantalla final para devolver la tablet. Queda montada aunque
 * el servidor vuelva a dibujar la página sin pase (al firmar se borra): así no se pierde el "¡Listo!".
 */
export function TabletSigning({
  view,
  isStation,
}: {
  view: SigningViewProps | null;
  isStation: boolean;
}) {
  const [finished, setFinished] = React.useState<"signed" | "cancelled" | null>(null);
  if (!finished && !view) {
    return (
      <div className="flex flex-col items-center gap-4">
        <EmptyState
          title="No hay una firma para hacer"
          description="Recepción la inicia desde la ficha del cliente, en este mismo puesto."
        />
        {isStation ? (
          <Link
            href="/admin/operador"
            className="inline-flex min-h-11 items-center font-medium text-brand underline"
          >
            Volver al puesto
          </Link>
        ) : null}
      </div>
    );
  }
  if (finished || !view) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <h1 className="text-2xl font-bold">
          {finished === "signed" ? "¡Listo, gracias!" : "Firma cancelada"}
        </h1>
        <p className="text-lg">Devolvé la tablet en recepción.</p>
        <Link
          href="/admin/operador"
          className="inline-flex min-h-11 items-center rounded-ui bg-brand px-4 font-medium text-brand-foreground"
        >
          Volver al puesto
        </Link>
      </div>
    );
  }
  return (
    <SigningForm
      view={view}
      submit={(input) => signOnTabletAction(input)}
      onCancel={async () => {
        await cancelTabletSigningAction({});
        setFinished("cancelled");
      }}
      onDone={() => setFinished("signed")}
    />
  );
}
