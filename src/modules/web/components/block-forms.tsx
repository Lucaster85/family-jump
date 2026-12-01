"use client";

import * as React from "react";
import type { Block } from "@/core/web/blocks";
import type { MediaItemView } from "@/core/web/media-view";
import { MediaField, RichTextField, TextField } from "@/ui";

type Data = Block["data"];

interface FormProps {
  idPrefix: string;
  data: Data;
  media: MediaItemView[];
  onChange: (data: Data) => void;
}

const text = (value: unknown) => (typeof value === "string" ? value : "");
const mediaId = (value: unknown) => (typeof value === "string" ? value : null);

/** Un formulario por tipo de bloque. Los límites de caracteres son los del esquema: el diseño no se rompe. */
export function BlockForm({ type, ...props }: FormProps & { type: Block["type"] }) {
  switch (type) {
    case "hero":
      return <HeroForm {...props} />;
    case "text":
      return <TextForm {...props} />;
    case "image":
      return <ImageForm {...props} />;
    default:
      return null;
  }
}

function HeroForm({ idPrefix, data, media, onChange }: FormProps) {
  const set = (patch: Data) => onChange({ ...data, ...patch });
  return (
    <div className="flex flex-col gap-3">
      <MediaField
        id={`${idPrefix}-media`}
        label="Imagen o video de fondo"
        value={mediaId(data.mediaId)}
        items={media}
        onChange={(value) => set({ mediaId: value })}
        hint="Opcional. Una foto va de fondo; un video se muestra debajo del título."
      />
      <TextField
        id={`${idPrefix}-title`}
        label="Título"
        maxLength={80}
        value={text(data.title)}
        onChange={(event) => set({ title: event.target.value })}
      />
      <TextField
        id={`${idPrefix}-subtitle`}
        label="Subtítulo"
        maxLength={160}
        value={text(data.subtitle)}
        onChange={(event) => set({ subtitle: event.target.value })}
        hint="Opcional."
      />
      <TextField
        id={`${idPrefix}-button-text`}
        label="Texto del botón"
        maxLength={30}
        value={text(data.buttonText)}
        onChange={(event) => set({ buttonText: event.target.value })}
        hint="Opcional. Si lo completás, el botón necesita su link."
      />
      <TextField
        id={`${idPrefix}-button-target`}
        label="Link del botón"
        inputMode="url"
        value={text(data.buttonTarget)}
        onChange={(event) => set({ buttonTarget: event.target.value })}
        hint="Una página del sitio (como /cumples) o una dirección que empiece con https://"
      />
    </div>
  );
}

function TextForm({ idPrefix, data, onChange }: FormProps) {
  const set = (patch: Data) => onChange({ ...data, ...patch });
  return (
    <div className="flex flex-col gap-3">
      <TextField
        id={`${idPrefix}-heading`}
        label="Título"
        maxLength={80}
        value={text(data.heading)}
        onChange={(event) => set({ heading: event.target.value })}
        hint="Opcional."
      />
      <RichTextField
        id={`${idPrefix}-body`}
        label="Texto"
        value={text(data.body)}
        onChange={(value) => set({ body: value })}
        hint="Podés usar negrita, listas y links."
      />
    </div>
  );
}

function ImageForm({ idPrefix, data, media, onChange }: FormProps) {
  const set = (patch: Data) => onChange({ ...data, ...patch });
  return (
    <div className="flex flex-col gap-3">
      <MediaField
        id={`${idPrefix}-media`}
        label="Imagen"
        kind="image"
        value={mediaId(data.mediaId)}
        items={media}
        onChange={(value) => set({ mediaId: value })}
      />
      <TextField
        id={`${idPrefix}-caption`}
        label="Pie de foto"
        maxLength={150}
        value={text(data.caption)}
        onChange={(event) => set({ caption: event.target.value })}
        hint="Opcional."
      />
      <TextField
        id={`${idPrefix}-link`}
        label="Link de la imagen"
        inputMode="url"
        value={text(data.linkTarget)}
        onChange={(event) => set({ linkTarget: event.target.value })}
        hint="Opcional. Una página del sitio (como /cumples) o una dirección que empiece con https://"
      />
    </div>
  );
}
