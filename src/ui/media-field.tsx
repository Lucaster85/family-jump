"use client";

import * as React from "react";
import type { MediaItemView } from "@/core/web/media-view";
import { Field } from "./field";
import { MediaThumbnail } from "./media-grid";
import { MediaPicker } from "./media-picker";
import { Button } from "./primitives/button";

/**
 * Campo para elegir una foto o un video de la biblioteca (el único: lo usa cada bloque y cada banner que
 * lleva un medio). Muestra el elegido, con botones para cambiarlo o quitarlo.
 */
export function MediaField({
  id,
  label,
  value,
  items,
  kind,
  onChange,
  error,
  hint,
}: {
  id: string;
  label: string;
  value: string | null;
  items: MediaItemView[];
  kind?: "image" | "video_embed";
  onChange: (mediaId: string | null) => void;
  error?: string;
  hint?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const current = value ? items.find((item) => item.id === value) : undefined;
  return (
    <Field label={label} htmlFor={id} error={error} hint={hint}>
      <div className="flex flex-wrap items-center gap-3">
        {current ? (
          <MediaThumbnail item={current} className="size-24" />
        ) : value ? (
          <p className="text-base text-muted-foreground">El medio elegido ya no existe.</p>
        ) : (
          <p className="text-base text-muted-foreground">Todavía no elegiste ninguno.</p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button id={id} type="button" variant="outline" onClick={() => setOpen(true)}>
            {value ? "Cambiar" : "Elegir de la biblioteca"}
          </Button>
          {value ? (
            <Button type="button" variant="ghost" onClick={() => onChange(null)}>
              Quitar
            </Button>
          ) : null}
        </div>
      </div>
      <MediaPicker
        open={open}
        items={items}
        kind={kind}
        selectedId={value}
        onClose={() => setOpen(false)}
        onChoose={(item) => {
          onChange(item.id);
          setOpen(false);
        }}
      />
    </Field>
  );
}
