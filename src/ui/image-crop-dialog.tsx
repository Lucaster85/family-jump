"use client";

import * as React from "react";
import Cropper, { type Area } from "react-easy-crop";
import { Dialog } from "./dialog";
import { Button } from "./primitives/button";
import { cn } from "./cn";

export interface CropShape {
  label: string;
  /** `null`: sin recorte, se sube la foto como está. */
  aspect: number | null;
}

/** Proporciones que se ofrecen cuando el bloque no pide una en particular. */
export const CROP_SHAPES: readonly CropShape[] = [
  { label: "Original", aspect: null },
  { label: "Cuadrada", aspect: 1 },
  { label: "Horizontal 4:3", aspect: 4 / 3 },
  { label: "Panorámica 16:9", aspect: 16 / 9 },
  { label: "Vertical 3:4", aspect: 3 / 4 },
];

/** Recorta la imagen en el navegador y devuelve un archivo nuevo (el servidor igual la vuelve a procesar). */
export async function cropToFile(
  source: string,
  area: Area,
  name: string,
  mime: "image/jpeg" | "image/png",
): Promise<File> {
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error("No se pudo leer la imagen"));
    element.src = source;
  });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(area.width);
  canvas.height = Math.round(area.height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No se pudo recortar la imagen");
  context.drawImage(
    image,
    area.x,
    area.y,
    area.width,
    area.height,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, mime, mime === "image/jpeg" ? 0.92 : undefined),
  );
  if (!blob) throw new Error("No se pudo recortar la imagen");
  return new File([blob], name, { type: mime });
}

/**
 * Recorte de una foto antes de subirla. Con `fixedAspect` (la proporción que pide el bloque) solo se
 * ofrece esa; sin ella, el local elige entre las de `CROP_SHAPES` o sube la original.
 */
export function ImageCropDialog({
  file,
  fixedAspect,
  pending,
  onCancel,
  onConfirm,
}: {
  file: File | null;
  fixedAspect?: number;
  pending?: boolean;
  onCancel: () => void;
  onConfirm: (file: File) => void;
}) {
  if (!file) return null;
  // Una foto nueva reinicia el recorte: el estado vive en el cuerpo, que se vuelve a crear con la foto.
  return (
    <CropBody
      key={`${file.name}-${file.size}-${file.lastModified}`}
      file={file}
      fixedAspect={fixedAspect}
      pending={pending}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}

function CropBody({
  file,
  fixedAspect,
  pending,
  onCancel,
  onConfirm,
}: {
  file: File;
  fixedAspect?: number;
  pending?: boolean;
  onCancel: () => void;
  onConfirm: (file: File) => void;
}) {
  const [source, setSource] = React.useState<string | null>(null);
  const [shape, setShape] = React.useState<CropShape>(
    fixedAspect ? { label: "Proporción del bloque", aspect: fixedAspect } : CROP_SHAPES[0],
  );
  const [crop, setCrop] = React.useState({ x: 0, y: 0 });
  const [zoom, setZoom] = React.useState(1);
  const [area, setArea] = React.useState<Area | null>(null);
  const [error, setError] = React.useState<string | undefined>();

  React.useEffect(() => {
    // La foto se lee en el navegador; nada sale del dispositivo hasta confirmar.
    const reader = new FileReader();
    reader.onload = () => setSource(typeof reader.result === "string" ? reader.result : null);
    reader.onerror = () => setError("No se pudo leer la foto.");
    reader.readAsDataURL(file);
    return () => reader.abort();
  }, [file]);

  async function confirm() {
    if (!source) return;
    if (shape.aspect === null || !area) return onConfirm(file);
    try {
      const mime = file.type === "image/png" ? "image/png" : "image/jpeg";
      const ext = mime === "image/png" ? "png" : "jpg";
      onConfirm(await cropToFile(source, area, `recorte.${ext}`, mime));
    } catch {
      setError("No se pudo recortar la foto. Probá con otra o subila sin recortar.");
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !pending && onCancel()}
      title="Recortar la foto"
      description={
        fixedAspect
          ? "Mové y acercá la foto para elegir qué parte se ve."
          : "Elegí una proporción, o subila sin recortar."
      }
      footer={
        <>
          <Button variant="outline" disabled={pending} onClick={onCancel}>
            Cancelar
          </Button>
          <Button disabled={pending || !source} onClick={() => void confirm()}>
            {pending ? "Subiendo…" : "Subir"}
          </Button>
        </>
      }
    >
      {!fixedAspect ? (
        <div role="group" aria-label="Proporción" className="flex flex-wrap gap-2">
          {CROP_SHAPES.map((option) => (
            <Button
              key={option.label}
              type="button"
              variant="outline"
              aria-pressed={shape.label === option.label}
              className={cn(shape.label === option.label && "border-brand text-brand")}
              onClick={() => setShape(option)}
            >
              {option.label}
            </Button>
          ))}
        </div>
      ) : null}
      {source && shape.aspect !== null ? (
        <div className="relative h-72 w-full overflow-hidden rounded-ui bg-black">
          <Cropper
            image={source}
            crop={crop}
            zoom={zoom}
            aspect={shape.aspect}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={(_, pixels) => setArea(pixels)}
          />
        </div>
      ) : source ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={source}
          alt="Vista previa de la foto"
          className="max-h-72 w-full rounded-ui object-contain"
        />
      ) : null}
      {shape.aspect !== null ? (
        <label className="flex items-center gap-3 text-base">
          Acercar
          <input
            type="range"
            min={1}
            max={3}
            step={0.05}
            value={zoom}
            onChange={(event) => setZoom(Number(event.target.value))}
            className="h-11 flex-1"
          />
        </label>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}
    </Dialog>
  );
}
