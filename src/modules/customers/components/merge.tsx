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
  LookupSelect,
  Select,
  StatusBadge,
  useToast,
  type LookupItem,
} from "@/ui";
import { searchCustomersAction } from "../actions/customer-actions";
import {
  mergeCustomersAction,
  mergeParticipantsAction,
  mergePreviewAction,
} from "../actions/merge-actions";

type Preview = Extract<Awaited<ReturnType<typeof mergePreviewAction>>, { ok: true }>["data"];

/** "Unir con otra ficha": elegir la otra, comparar, decidir cuál queda y confirmar. */
export function MergeCustomerButton({ customerId }: { customerId: string }) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [open, setOpen] = React.useState(false);
  const [other, setOther] = React.useState<LookupItem | null>(null);
  const [preview, setPreview] = React.useState<Preview | null>(null);
  const [survivorId, setSurvivorId] = React.useState<string | null>(null);
  const [confirming, setConfirming] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const [idempotencyKey, setIdempotencyKey] = React.useState(() => crypto.randomUUID());

  async function search(query: string, limit: number) {
    const result = await searchCustomersAction({ query, limit });
    return result.ok ? result.data.filter((item) => item.id !== customerId) : null;
  }

  async function pick(item: LookupItem | null) {
    setOther(item);
    setPreview(null);
    setError(undefined);
    if (!item) return;
    const result = await mergePreviewAction({ a: customerId, b: item.id });
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setPreview(result.data);
    setSurvivorId(result.data.suggestedSurvivorId);
  }

  async function merge() {
    if (!preview || !survivorId || pending) return;
    const discardedId = preview.cards.find((card) => card.id !== survivorId)!.id;
    setPending(true);
    setError(undefined);
    const result = await mergeCustomersAction({ survivorId, discardedId }, { idempotencyKey });
    setPending(false);
    setConfirming(false);
    if (!result.ok) {
      setError(result.message);
      setIdempotencyKey(crypto.randomUUID());
      return;
    }
    toast.show("Fichas unidas", "success");
    setOpen(false);
    router.push(`/admin/clientes/${survivorId}`);
    router.refresh();
  }

  const survivor = preview?.cards.find((card) => card.id === survivorId);
  const discarded = preview?.cards.find((card) => card.id !== survivorId);

  return (
    <>
      <Button
        variant="outline"
        className="self-start"
        onClick={() => {
          setOther(null);
          setPreview(null);
          setError(undefined);
          setOpen(true);
        }}
      >
        Unir con otra ficha
      </Button>
      <BottomSheet
        open={open}
        onOpenChange={(value) => !value && !pending && setOpen(false)}
        title="Unir con otra ficha"
        description="Para cuando la misma persona quedó cargada dos veces. Todo pasa a la ficha que queda."
        footer={
          <Button
            disabled={!preview || Boolean(preview.blocked) || !survivorId}
            onClick={() => setConfirming(true)}
          >
            Unir
          </Button>
        }
      >
        <div className="flex flex-col gap-3">
          <LookupSelect
            id={`${uid}-other`}
            label="La otra ficha"
            placeholder="Buscala por documento, teléfono o nombre"
            search={search}
            value={other?.id ?? null}
            onChange={(_, item) => void pick(item)}
          />
          {preview ? (
            <fieldset className="flex flex-col gap-2">
              <legend className="pb-1 text-base font-semibold">¿Cuál queda?</legend>
              {preview.cards.map((card) => (
                <label
                  key={card.id}
                  className="flex items-start gap-3 rounded-ui border border-border p-3"
                >
                  <input
                    type="radio"
                    name={`${uid}-survivor`}
                    className="mt-1 size-5"
                    checked={survivorId === card.id}
                    onChange={() => setSurvivorId(card.id)}
                  />
                  <span className="flex flex-1 flex-col gap-1">
                    <span className="flex flex-wrap items-center gap-2 font-semibold">
                      {card.firstName} {card.lastName}
                      {card.hasAccount ? <StatusBadge tone="info">Cuenta web</StatusBadge> : null}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {[card.documentNumber, card.phone, card.email].filter(Boolean).join(" · ") ||
                        "Sin datos de contacto"}
                    </span>
                    <span className="text-sm">
                      {card.children} en la familia · {card.signatures} firmas · {card.billing}{" "}
                      datos de factura
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>
          ) : null}
          {preview?.blocked ? (
            <p role="alert" className="text-base font-medium text-danger">
              {preview.blocked}
            </p>
          ) : null}
          {error ? (
            <p role="alert" className="text-base font-medium text-danger">
              {error}
            </p>
          ) : null}
        </div>
      </BottomSheet>
      <ConfirmDialog
        open={confirming}
        title="Unir las fichas"
        message={
          survivor && discarded
            ? `Queda la ficha de ${survivor.firstName} ${survivor.lastName}. La de ${discarded.firstName} ${discarded.lastName} pasa a ella con sus chicos, firmas y datos, y deja de aparecer. No se puede deshacer.`
            : ""
        }
        confirmLabel="Unir"
        destructive
        pending={pending}
        onCancel={() => setConfirming(false)}
        onConfirm={() => void merge()}
      />
    </>
  );
}

export interface MergeableMember {
  participantId: string;
  name: string;
  detail: string;
}

/** Chicos repetidos de la familia: la sugerencia y "Unir dos chicos". */
export function MergeParticipantsPanel({
  customerId,
  members,
  suggestion,
}: {
  customerId: string;
  members: MergeableMember[];
  /** Un par que parece la misma persona (mismo nombre y apellido, o mismo nombre y fecha). */
  suggestion: [string, string] | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [open, setOpen] = React.useState(false);
  const [survivorId, setSurvivorId] = React.useState("");
  const [discardedId, setDiscardedId] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const [idempotencyKey, setIdempotencyKey] = React.useState(() => crypto.randomUUID());
  const name = (id: string) => members.find((member) => member.participantId === id)?.name ?? "";

  function start(pair: [string, string] | null) {
    setSurvivorId(pair?.[0] ?? members[0]?.participantId ?? "");
    setDiscardedId(pair?.[1] ?? members[1]?.participantId ?? "");
    setError(undefined);
    setOpen(true);
  }

  async function merge() {
    if (pending) return;
    setPending(true);
    setError(undefined);
    const result = await mergeParticipantsAction(
      { customerId, survivorId, discardedId },
      { idempotencyKey },
    );
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      setIdempotencyKey(crypto.randomUUID());
      return;
    }
    toast.show("Listo, quedó una sola persona", "success");
    setOpen(false);
    router.refresh();
  }

  if (members.length < 2) return null;
  const options = members.map((member) => ({
    value: member.participantId,
    label: `${member.name} (${member.detail})`,
  }));
  return (
    <>
      {suggestion ? (
        <Card className="flex flex-col gap-2 border-amber-300 bg-amber-50" role="status">
          <CardTitle>¿Son la misma persona?</CardTitle>
          <CardText>
            {name(suggestion[0])} y {name(suggestion[1])} parecen la misma persona cargada dos
            veces.
          </CardText>
          <Button className="self-start" onClick={() => start(suggestion)}>
            Unir
          </Button>
        </Card>
      ) : (
        <Button variant="ghost" className="self-start" onClick={() => start(null)}>
          ¿Hay un chico repetido? Unir dos chicos
        </Button>
      )}
      <BottomSheet
        open={open}
        onOpenChange={(value) => !value && !pending && setOpen(false)}
        title="Unir dos chicos"
        description="Queda uno solo, con las firmas de los dos. No se puede deshacer."
        footer={
          <Button
            disabled={pending || !survivorId || !discardedId || survivorId === discardedId}
            onClick={() => void merge()}
          >
            Unir
          </Button>
        }
      >
        <div className="flex flex-col gap-3">
          <Select
            id={`${uid}-keep`}
            label="Queda"
            value={survivorId}
            options={options}
            onChange={(event) => setSurvivorId(event.target.value)}
          />
          <Select
            id={`${uid}-drop`}
            label="Se une a ese y deja de aparecer"
            value={discardedId}
            options={options}
            onChange={(event) => setDiscardedId(event.target.value)}
          />
          {error ? (
            <p role="alert" className="text-base font-medium text-danger">
              {error}
            </p>
          ) : null}
        </div>
      </BottomSheet>
    </>
  );
}
