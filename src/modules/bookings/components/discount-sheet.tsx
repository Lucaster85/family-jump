"use client";

import * as React from "react";
import { formatMoney } from "@/core/money";
import { BottomSheet, Button, Select, TextField, useDebouncedValue } from "@/ui";

export interface DiscountDraft {
  scope: "item" | "sale";
  lineIndex: number | null;
  kind: "percent" | "amount";
  value: string;
  reason: string;
}

export interface DiscountPreview {
  listTotal: string;
  before: string;
  after: string;
  percent: number;
  needsAuthorization: boolean;
}

/**
 * "Hacer un descuento" (plan de la etapa 4, paso RS7): a toda la reserva o a una línea, en porcentaje o
 * monto, con motivo obligatorio. La vista del resultado ("$ 20.000 → $ 18.000 · 10 %") la calcula el
 * servidor; si supera el tope de quien opera, avisa que hace falta la autorización de alguien con un tope
 * mayor.
 */
export function DiscountSheet({
  open,
  onOpenChange,
  lines,
  preview,
  onApply,
  pending,
  error,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Las líneas a las que se puede hacer un descuento por ítem. */
  lines: { index: number; name: string }[];
  preview: (draft: DiscountDraft) => Promise<DiscountPreview | { error: string }>;
  onApply: (draft: DiscountDraft, needsAuthorization: boolean) => void;
  pending?: boolean;
  error?: string;
}) {
  const uid = React.useId();
  const [target, setTarget] = React.useState("sale");
  const [kind, setKind] = React.useState<"percent" | "amount">("percent");
  const [value, setValue] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [result, setResult] = React.useState<{
    key: string;
    value: DiscountPreview | { error: string };
  } | null>(null);
  const draft: DiscountDraft = {
    scope: target === "sale" ? "sale" : "item",
    lineIndex: target === "sale" ? null : Number(target),
    kind,
    value: value.replace(",", "."),
    reason: reason || "—",
  };
  const key = useDebouncedValue(JSON.stringify([target, kind, value]), 300);
  const previewRef = React.useRef(preview);
  React.useEffect(() => {
    previewRef.current = preview;
  });
  React.useEffect(() => {
    if (!open) return;
    const [t, k, v] = JSON.parse(key) as [string, "percent" | "amount", string];
    if (!v || Number(v.replace(",", ".")) <= 0) return;
    let alive = true;
    void previewRef
      .current({
        scope: t === "sale" ? "sale" : "item",
        lineIndex: t === "sale" ? null : Number(t),
        kind: k,
        value: v.replace(",", "."),
        reason: "—",
      })
      .then((next) => {
        if (alive) setResult({ key, value: next });
      });
    return () => {
      alive = false;
    };
  }, [key, open]);
  const shown = result && result.key === key && value ? result.value : null;
  const ok = shown && !("error" in shown) ? shown : null;
  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Hacer un descuento"
      footer={
        <Button
          disabled={pending || !ok || !reason.trim()}
          onClick={() => ok && onApply({ ...draft, reason: reason.trim() }, ok.needsAuthorization)}
        >
          {ok?.needsAuthorization ? "Pedir autorización" : "Aplicar descuento"}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <Select
          id={`${uid}-target`}
          label="A qué"
          options={[
            { value: "sale", label: "A toda la reserva" },
            ...lines.map((line) => ({ value: String(line.index), label: line.name })),
          ]}
          value={target}
          onChange={(event) => setTarget(event.target.value)}
        />
        <Select
          id={`${uid}-kind`}
          label="Cómo"
          options={[
            { value: "percent", label: "Porcentaje" },
            { value: "amount", label: "Monto" },
          ]}
          value={kind}
          onChange={(event) => setKind(event.target.value as "percent" | "amount")}
        />
        <TextField
          id={`${uid}-value`}
          label={kind === "percent" ? "Porcentaje" : "Monto"}
          inputMode="decimal"
          value={value}
          onChange={(event) => setValue(event.target.value.replace(/[^\d,.]/g, ""))}
        />
        <TextField
          id={`${uid}-reason`}
          label="Motivo"
          required
          maxLength={200}
          value={reason}
          hint="Queda registrado junto con quién lo hizo y quién lo autorizó."
          onChange={(event) => setReason(event.target.value)}
        />
        {ok ? (
          <p className="text-lg font-semibold" aria-live="polite">
            <span className="text-muted-foreground line-through">{formatMoney(ok.before)}</span> →{" "}
            {formatMoney(ok.after)} · {ok.percent.toLocaleString("es-AR")} %
          </p>
        ) : null}
        {shown && "error" in shown ? (
          <p role="alert" className="text-base font-medium text-danger">
            {shown.error}
          </p>
        ) : null}
        {ok?.needsAuthorization ? (
          <p role="status" className="text-base font-medium text-warning">
            Necesitás la autorización de alguien con un tope mayor.
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="text-base font-medium text-danger">
            {error}
          </p>
        ) : null}
      </div>
    </BottomSheet>
  );
}
