"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import {
  BottomSheet,
  Button,
  Card,
  CardText,
  CardTitle,
  ConfirmDialog,
  Dialog,
  EmptyState,
  RichText,
  RichTextField,
  StatusBadge,
  SwitchField,
  Tabs,
  TextField,
  useToast,
} from "@/ui";
import {
  publishLegalVersionAction,
  resetLegalDraftAction,
  saveLegalDraftAction,
  updateLegalDocumentAction,
} from "../actions/legal-actions";

export interface LegalVersionView {
  id: string;
  versionNumber: number;
  content: string;
  status: string;
  requiresResign: boolean;
  changeNote: string | null;
  publishedAt: string | null;
  publishedBy: string | null;
}

export interface LegalEditorProps {
  id: string;
  name: string;
  requiresSignature: boolean;
  validityDays: number | null;
  draft: LegalVersionView | null;
  published: LegalVersionView | null;
  history: LegalVersionView[];
  canPublish: boolean;
  timeZone: string;
}

type Result = { ok: boolean; message?: string; fieldErrors?: Record<string, string[]> };

/**
 * Editor de un texto legal (paso C3): **Texto** (el borrador, con vista previa y Publicar),
 * **Versiones** (lo publicado, en solo lectura) y **Ajustes** (nombre y vigencia).
 */
export function LegalEditor(props: LegalEditorProps) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const initial = props.draft?.content ?? props.published?.content ?? "";
  const [content, setContent] = React.useState(initial);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const [publishing, setPublishing] = React.useState(false);
  const [resetting, setResetting] = React.useState(false);
  const [requiresResign, setRequiresResign] = React.useState(true);
  const [changeNote, setChangeNote] = React.useState("");
  const [viewing, setViewing] = React.useState<LegalVersionView | null>(null);
  const [name, setName] = React.useState(props.name);
  const [expires, setExpires] = React.useState(props.validityDays !== null);
  const [days, setDays] = React.useState(String(props.validityDays ?? 365));
  const [publishKey, setPublishKey] = React.useState(() => crypto.randomUUID());

  const dirty = content !== (props.draft?.content ?? props.published?.content ?? "");
  const canPublishNow = Boolean(props.draft) && !dirty;
  const isFirst = !props.published;
  const date = (iso: string | null) =>
    iso
      ? new Intl.DateTimeFormat("es-AR", { dateStyle: "short", timeZone: props.timeZone }).format(
          new Date(iso),
        )
      : "";

  async function run(task: () => Promise<Result>, done: string, after?: () => void) {
    if (pending) return false;
    setPending(true);
    setError(undefined);
    const result = await task();
    setPending(false);
    if (!result.ok) {
      setError(Object.values(result.fieldErrors ?? {})[0]?.[0] ?? result.message);
      return false;
    }
    toast.show(done, "success");
    after?.();
    router.refresh();
    return true;
  }

  const errorText = error ? (
    <p role="alert" className="text-base font-medium text-danger">
      {error}
    </p>
  ) : null;

  const textTab = (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-1">
        <CardText>
          {props.published
            ? `Versión ${props.published.versionNumber}, vigente desde el ${date(props.published.publishedAt)}.`
            : "Todavía no hay una versión publicada: hasta publicar, no se pide a nadie."}
        </CardText>
        {props.draft ? (
          <CardText className="text-sm">
            Estás editando el borrador de la versión {props.draft.versionNumber}.
          </CardText>
        ) : null}
      </Card>
      <RichTextField
        id={`${uid}-content`}
        label="Texto"
        rows={16}
        maxLength={60000}
        value={content}
        onChange={setContent}
        hint="Negrita, cursiva, listas y links. Un título se escribe como un párrafo en negrita."
      />
      {errorText}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          disabled={pending || !dirty || !content.trim()}
          onClick={() =>
            void run(() => saveLegalDraftAction({ id: props.id, content }), "Borrador guardado")
          }
        >
          Guardar borrador
        </Button>
        {props.canPublish ? (
          <Button
            disabled={pending || !canPublishNow}
            onClick={() => {
              setError(undefined);
              setRequiresResign(true);
              setChangeNote("");
              setPublishing(true);
            }}
          >
            Publicar
          </Button>
        ) : null}
        {props.draft && props.published ? (
          <Button variant="ghost" disabled={pending} onClick={() => setResetting(true)}>
            Volver al texto publicado
          </Button>
        ) : null}
      </div>
      {dirty ? (
        <CardText className="text-sm">Guardá el borrador para poder publicarlo.</CardText>
      ) : null}
      <section className="flex flex-col gap-2" aria-labelledby={`${uid}-preview`}>
        <h2 id={`${uid}-preview`} className="text-lg font-semibold">
          Vista previa
        </h2>
        <Card>
          {content.trim() ? (
            <RichText>{content}</RichText>
          ) : (
            <CardText>Escribí el texto para verlo.</CardText>
          )}
        </Card>
      </section>
    </div>
  );

  const versionsTab =
    props.history.length === 0 ? (
      <EmptyState title="Todavía no hay versiones publicadas" />
    ) : (
      <ul className="flex flex-col gap-3">
        {props.history.map((version) => (
          <li key={version.id}>
            <Card className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="mr-auto">Versión {version.versionNumber}</CardTitle>
                {version.status === "published" ? (
                  <StatusBadge tone="success">Vigente</StatusBadge>
                ) : (
                  <StatusBadge tone="neutral">Anterior</StatusBadge>
                )}
              </div>
              <CardText className="text-sm">
                Publicada el {date(version.publishedAt)} ·{" "}
                {version.requiresResign ? "Exigió volver a firmar" : "Corrección menor"}
              </CardText>
              {version.changeNote ? <CardText>{version.changeNote}</CardText> : null}
              <Button variant="outline" className="self-start" onClick={() => setViewing(version)}>
                Ver el texto
              </Button>
            </Card>
          </li>
        ))}
      </ul>
    );

  const settingsTab = (
    <div className="flex flex-col gap-4">
      <TextField
        id={`${uid}-name`}
        label="Nombre"
        maxLength={120}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      {props.requiresSignature ? (
        <>
          <SwitchField
            id={`${uid}-expires`}
            label="La firma vence"
            hint="Apagado, la firma vale hasta que publiques una versión que exija volver a firmar."
            checked={expires}
            onCheckedChange={setExpires}
          />
          {expires ? (
            <TextField
              id={`${uid}-days`}
              label="Días que vale la firma"
              type="number"
              inputMode="numeric"
              min={1}
              max={3650}
              value={days}
              onChange={(event) => setDays(event.target.value)}
              hint="365 es un año. Cambiarlo no cambia las firmas ya hechas."
            />
          ) : null}
        </>
      ) : null}
      {errorText}
      <Button
        className="self-start"
        disabled={pending}
        onClick={() =>
          void run(
            () =>
              updateLegalDocumentAction({
                id: props.id,
                settings: {
                  name,
                  validityDays: props.requiresSignature && expires ? Number(days) || 0 : null,
                },
              }),
            "Ajustes guardados",
          )
        }
      >
        Guardar ajustes
      </Button>
    </div>
  );

  return (
    <>
      <Tabs
        items={[
          { value: "texto", label: "Texto", content: textTab },
          { value: "versiones", label: "Versiones", content: versionsTab },
          { value: "ajustes", label: "Ajustes", content: settingsTab },
        ]}
      />

      <BottomSheet
        open={publishing}
        onOpenChange={(open) => !open && !pending && setPublishing(false)}
        title={`Publicar la versión ${props.draft?.versionNumber ?? ""}`}
        footer={
          <Button
            disabled={pending}
            onClick={() =>
              void run(
                () =>
                  publishLegalVersionAction(
                    { id: props.id, requiresResign: isFirst ? true : requiresResign, changeNote },
                    { idempotencyKey: publishKey },
                  ),
                "Versión publicada",
                () => {
                  setPublishing(false);
                  setPublishKey(crypto.randomUUID());
                },
              )
            }
          >
            Publicar
          </Button>
        }
      >
        <div className="flex flex-col gap-3">
          {isFirst ? (
            <CardText>Es la primera versión: desde que la publiques, se pide a todos.</CardText>
          ) : (
            <fieldset className="flex flex-col gap-2">
              <legend className="pb-1 text-base font-semibold">¿Qué tipo de cambio es?</legend>
              <label className="flex min-h-11 items-start gap-3 rounded-ui border border-border p-3">
                <input
                  type="radio"
                  name={`${uid}-kind`}
                  className="mt-1 size-5"
                  checked={requiresResign}
                  onChange={() => setRequiresResign(true)}
                />
                <span>
                  <strong>Cambio importante:</strong> todos tienen que volver a firmar.
                </span>
              </label>
              <label className="flex min-h-11 items-start gap-3 rounded-ui border border-border p-3">
                <input
                  type="radio"
                  name={`${uid}-kind`}
                  className="mt-1 size-5"
                  checked={!requiresResign}
                  onChange={() => setRequiresResign(false)}
                />
                <span>
                  <strong>Corrección menor:</strong> las firmas anteriores siguen valiendo.
                </span>
              </label>
            </fieldset>
          )}
          <TextField
            id={`${uid}-note`}
            label="Qué cambió"
            maxLength={300}
            value={changeNote}
            onChange={(event) => setChangeNote(event.target.value)}
            hint="Opcional. Queda en el historial de versiones."
          />
          {errorText}
        </div>
      </BottomSheet>

      <ConfirmDialog
        open={resetting}
        title="Volver al texto publicado"
        message="El borrador vuelve a tener el texto de la versión vigente. Se pierden los cambios sin publicar."
        confirmLabel="Volver"
        pending={pending}
        onCancel={() => setResetting(false)}
        onConfirm={() =>
          void run(
            () => resetLegalDraftAction({ id: props.id }),
            "Borrador restablecido",
            () => {
              setResetting(false);
              setContent(props.published?.content ?? "");
            },
          )
        }
      />

      <Dialog
        open={viewing !== null}
        onOpenChange={(open) => !open && setViewing(null)}
        title={viewing ? `Versión ${viewing.versionNumber}` : ""}
      >
        {viewing ? <RichText>{viewing.content}</RichText> : null}
      </Dialog>
    </>
  );
}
