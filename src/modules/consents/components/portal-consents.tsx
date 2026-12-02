"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import {
  Button,
  Card,
  CardList,
  CardText,
  CardTitle,
  CheckboxField,
  StatusBadge,
  useToast,
} from "@/ui";
import { getMyConsentPdfUrlAction, signMyConsentAction } from "../actions/portal-consent-actions";
import { SigningForm } from "./tablet-signing";

export interface ConsentMember {
  participantId: string;
  name: string;
  covered: boolean;
  badge: { text: string; tone: "success" | "warning" | "danger" } | null;
}

/**
 * Firmar el consentimiento desde el celular (paso C6): primero a quiénes cubre (vienen marcados los que
 * no lo tienen al día), después el texto, "Leí y acepto" y la firma con el dedo.
 */
export function MyConsentSigning({
  version,
  signerName,
  needsDocument,
  members,
}: {
  version: { id: string; number: number; documentName: string; content: string };
  signerName: string;
  needsDocument: boolean;
  members: ConsentMember[];
}) {
  const router = useRouter();
  const uid = React.useId();
  const [selected, setSelected] = React.useState(() =>
    members.filter((member) => !member.covered).map((member) => member.participantId),
  );
  const [step, setStep] = React.useState<"choose" | "sign" | "done">("choose");
  const [idempotencyKey] = React.useState(() => crypto.randomUUID());
  const chosen = members.filter((member) => selected.includes(member.participantId));

  if (step === "done") {
    return (
      <Card className="flex flex-col gap-3" role="status">
        <CardTitle>¡Listo, gracias!</CardTitle>
        <CardText>Quedaron cubiertos: {chosen.map((member) => member.name).join(", ")}.</CardText>
        <CardText className="text-sm">
          En un minuto vas a poder descargar el PDF desde Mis consentimientos.
        </CardText>
        <Link href="/cuenta" className="font-medium text-brand underline">
          Volver a mi cuenta
        </Link>
      </Card>
    );
  }

  if (step === "choose") {
    return (
      <div className="flex flex-col gap-4">
        <CardText>¿Por quién firmás?</CardText>
        <div className="flex flex-col gap-2">
          {members.map((member) => (
            <div key={member.participantId} className="flex flex-col gap-1">
              <CheckboxField
                id={`${uid}-${member.participantId}`}
                label={member.name}
                checked={selected.includes(member.participantId)}
                onCheckedChange={(checked) =>
                  setSelected((list) =>
                    checked
                      ? [...list, member.participantId]
                      : list.filter((value) => value !== member.participantId),
                  )
                }
              />
              {member.badge ? (
                <StatusBadge tone={member.badge.tone} className="ml-9 self-start">
                  {member.badge.text}
                </StatusBadge>
              ) : null}
            </div>
          ))}
        </div>
        <Button
          size="large"
          className="sm:self-start"
          disabled={selected.length === 0}
          onClick={() => setStep("sign")}
        >
          Seguir
        </Button>
      </div>
    );
  }

  return (
    <SigningForm
      view={{
        documentName: version.documentName,
        versionNumber: version.number,
        content: version.content,
        signerName,
        needsDocument,
        covers: chosen.map((member) => member.name),
      }}
      submit={(input) =>
        signMyConsentAction(
          { ...input, versionId: version.id, participantIds: selected },
          { idempotencyKey },
        )
      }
      onCancel={() => setStep("choose")}
      onDone={() => {
        setStep("done");
        router.refresh();
      }}
    />
  );
}

export interface MySignatureView {
  id: string;
  title: string;
  signedAtText: string;
  covers: string;
  pdfStatus: string;
}

/** Lo que firmaste y aceptaste, con su PDF. */
export function MySignatures({ items }: { items: MySignatureView[] }) {
  const toast = useToast();
  async function download(signatureId: string) {
    const result = await getMyConsentPdfUrlAction({ signatureId });
    if (!result.ok) {
      toast.show(result.message, "error");
      return;
    }
    window.open(result.data.url, "_blank", "noopener");
  }
  return (
    <CardList
      items={items}
      getKey={(item) => item.id}
      empty={{
        title: "Todavía no firmaste nada",
        description: "Cuando firmes, vas a ver acá la copia.",
      }}
      renderItem={(item) => (
        <Card className="flex flex-col gap-1">
          <CardTitle>{item.title}</CardTitle>
          <CardText className="text-sm">{item.signedAtText}</CardText>
          {item.covers ? <CardText className="text-sm">Cubre a: {item.covers}</CardText> : null}
          {item.pdfStatus === "ready" ? (
            <Button variant="outline" className="self-start" onClick={() => void download(item.id)}>
              Descargar PDF
            </Button>
          ) : item.pdfStatus === "pending" ? (
            <StatusBadge tone="info" className="self-start">
              Generando el PDF
            </StatusBadge>
          ) : null}
        </Card>
      )}
    />
  );
}
