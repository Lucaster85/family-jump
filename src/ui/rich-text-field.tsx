"use client";

import * as React from "react";
import { Field } from "./field";
import { Button } from "./primitives/button";
import { inputClasses } from "./primitives/input";
import { RichText } from "./rich-text";
import { cn } from "./cn";

interface Props {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  rows?: number;
  maxLength?: number;
}

/**
 * Campo de texto enriquecido de la web (Markdown acotado): un cuadro de texto con tres botones
 * (negrita, lista y link) y una vista previa. No hay editor visual: es lo más simple de usar y no se puede romper.
 */
export function RichTextField({
  id,
  label,
  value,
  onChange,
  error,
  hint,
  rows = 6,
  maxLength = 4000,
}: Props) {
  const ref = React.useRef<HTMLTextAreaElement>(null);
  const [preview, setPreview] = React.useState(false);

  /** Edita lo seleccionado y deja el cursor donde corresponde. */
  function edit(transform: (selected: string) => { text: string; select?: [number, number] }) {
    const area = ref.current;
    if (!area) return;
    const start = area.selectionStart;
    const end = area.selectionEnd;
    const { text, select } = transform(value.slice(start, end));
    const next = value.slice(0, start) + text + value.slice(end);
    onChange(next);
    requestAnimationFrame(() => {
      area.focus();
      const [from, to] = select ?? [start + text.length, start + text.length];
      area.setSelectionRange(start + from, start + to);
    });
  }

  const bold = () =>
    edit((selected) =>
      selected ? { text: `**${selected}**` } : { text: "**texto**", select: [2, 7] },
    );
  const list = () =>
    edit((selected) => {
      const lines = (selected || "elemento").split("\n");
      return { text: lines.map((line) => `- ${line.replace(/^[-*]\s+/, "")}`).join("\n") };
    });
  const link = () =>
    edit((selected) => {
      const label = selected || "texto del link";
      const text = `[${label}](https://)`;
      // Deja el cursor entre "https://" y el paréntesis para que se escriba la dirección.
      return { text, select: [text.length - 1, text.length - 1] };
    });

  return (
    <Field label={label} htmlFor={id} error={error} hint={hint}>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" onClick={bold} disabled={preview}>
          <strong>Negrita</strong>
        </Button>
        <Button type="button" variant="outline" onClick={list} disabled={preview}>
          Lista
        </Button>
        <Button type="button" variant="outline" onClick={link} disabled={preview}>
          Link
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="ml-auto"
          aria-pressed={preview}
          onClick={() => setPreview((v) => !v)}
        >
          {preview ? "Seguir editando" : "Vista previa"}
        </Button>
      </div>
      {preview ? (
        <div
          className="min-h-24 rounded-ui border border-border bg-muted/40 p-3"
          aria-label="Vista previa del texto"
        >
          {value.trim() ? (
            <RichText>{value}</RichText>
          ) : (
            <p className="text-muted-foreground">Todavía no escribiste nada.</p>
          )}
        </div>
      ) : (
        <textarea
          id={id}
          ref={ref}
          rows={rows}
          maxLength={maxLength}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          className={cn(inputClasses, "min-h-32 py-2 leading-6")}
        />
      )}
    </Field>
  );
}
