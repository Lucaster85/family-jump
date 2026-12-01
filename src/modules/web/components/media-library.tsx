"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { normalizeText } from "@/core/text";
import {
  allTags,
  filterMedia,
  normalizeTags,
  watchUrl,
  type MediaItemView,
} from "@/core/web/media-view";
import {
  BottomSheet,
  Button,
  Card,
  CardText,
  ConfirmDialog,
  ImageCropDialog,
  MediaGrid,
  MediaThumbnail,
  SearchBar,
  TextField,
  icons,
  useToast,
} from "@/ui";
import {
  addVideoAction,
  deleteMediaAction,
  updateMediaAction,
  uploadMediaAction,
} from "../actions/media-actions";

type Result = {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string[]>;
};

const errorText = (result: Result) =>
  Object.values(result.fieldErrors ?? {})[0]?.[0] ?? result.message ?? "No se pudo guardar";

/**
 * Biblioteca de medios: fotos y videos de la web. Buscador por descripción o etiqueta, subida con recorte,
 * videos enlazados de YouTube o Vimeo, y detalle para editar el texto alternativo y las etiquetas.
 */
export function MediaLibrary({
  items,
  uploadAvailable,
}: {
  items: MediaItemView[];
  uploadAvailable: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const fileInput = React.useRef<HTMLInputElement>(null);
  const [query, setQuery] = React.useState("");
  const [tag, setTag] = React.useState("");
  const [cropping, setCropping] = React.useState<File | null>(null);
  const [videoSheet, setVideoSheet] = React.useState(false);
  const [detail, setDetail] = React.useState<MediaItemView | null>(null);
  const [removing, setRemoving] = React.useState<MediaItemView | null>(null);
  const [videoUrl, setVideoUrl] = React.useState("");
  const [alt, setAlt] = React.useState("");
  const [tagsText, setTagsText] = React.useState("");
  const [error, setError] = React.useState<string | undefined>();
  const [pending, setPending] = React.useState(false);

  const shown = filterMedia(items, { query, tag }, normalizeText);
  const tags = allTags(items);

  async function run(task: () => Promise<Result>, done: string, after?: () => void) {
    if (pending) return;
    setPending(true);
    setError(undefined);
    const result = await task();
    setPending(false);
    if (!result.ok) {
      setError(errorText(result));
      return;
    }
    toast.show(done, "success");
    after?.();
    router.refresh();
  }

  function openDetail(item: MediaItemView) {
    setError(undefined);
    setAlt(item.altText);
    setTagsText(item.tags.join(", "));
    setDetail(item);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        <Button disabled={!uploadAvailable || pending} onClick={() => fileInput.current?.click()}>
          <icons.Upload className="size-5" aria-hidden /> Subir foto
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            setError(undefined);
            setVideoUrl("");
            setAlt("");
            setTagsText("");
            setVideoSheet(true);
          }}
        >
          <icons.Video className="size-5" aria-hidden /> Agregar video
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          aria-label="Elegir una foto"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) setCropping(file);
          }}
        />
      </div>
      {!uploadAvailable ? (
        <Card>
          <CardText>
            La subida de fotos todavía no está configurada en esta instalación. Los videos de
            YouTube o Vimeo se pueden agregar igual.
          </CardText>
        </Card>
      ) : (
        <CardText className="text-sm">JPG, PNG o WebP, de hasta 10 MB.</CardText>
      )}

      <SearchBar
        value={query}
        onChange={setQuery}
        placeholder="Buscar por descripción o etiqueta"
      />
      {tags.length > 0 ? (
        <div role="group" aria-label="Etiquetas" className="flex flex-wrap gap-2">
          {tags.map((entry) => (
            <Button
              key={entry}
              type="button"
              variant="outline"
              aria-pressed={tag === entry}
              className={`min-h-9 px-3 text-sm ${tag === entry ? "border-brand text-brand" : ""}`}
              onClick={() => setTag(tag === entry ? "" : entry)}
            >
              {entry}
            </Button>
          ))}
        </div>
      ) : null}

      <MediaGrid
        items={shown}
        onSelect={openDetail}
        emptyText={
          items.length === 0
            ? "Todavía no cargaste fotos ni videos."
            : "No hay nada con esa búsqueda."
        }
      />

      <ImageCropDialog
        file={cropping}
        pending={pending}
        onCancel={() => setCropping(null)}
        onConfirm={(file) =>
          void run(
            () => uploadMediaAction({ file, altText: "", tags: [] }),
            "Foto subida. Tocala para agregarle una descripción.",
            () => setCropping(null),
          )
        }
      />

      <BottomSheet
        open={videoSheet}
        onOpenChange={(open) => !open && !pending && setVideoSheet(false)}
        title="Agregar un video"
        description="Pegá la dirección de un video de YouTube o de Vimeo."
        footer={
          <Button
            disabled={pending || !videoUrl.trim()}
            onClick={() =>
              void run(
                () =>
                  addVideoAction({
                    url: videoUrl,
                    altText: alt,
                    tags: normalizeTags(tagsText),
                  }),
                "Video agregado",
                () => setVideoSheet(false),
              )
            }
          >
            Agregar
          </Button>
        }
      >
        <TextField
          id={`${uid}-video`}
          label="Dirección del video"
          type="url"
          inputMode="url"
          value={videoUrl}
          onChange={(event) => setVideoUrl(event.target.value)}
          hint="Empieza con https://"
          error={error}
        />
        <TextField
          id={`${uid}-video-alt`}
          label="Descripción"
          value={alt}
          onChange={(event) => setAlt(event.target.value)}
          hint="Qué se ve en el video."
        />
        <TextField
          id={`${uid}-video-tags`}
          label="Etiquetas"
          value={tagsText}
          onChange={(event) => setTagsText(event.target.value)}
          hint="Separadas por coma, por ejemplo: cumples, verano"
        />
      </BottomSheet>

      <BottomSheet
        open={detail !== null}
        onOpenChange={(open) => !open && !pending && setDetail(null)}
        title={detail?.kind === "video_embed" ? "Video" : "Foto"}
        footer={
          detail ? (
            <>
              <Button variant="outline" disabled={pending} onClick={() => setRemoving(detail)}>
                Borrar
              </Button>
              <Button
                disabled={pending}
                onClick={() =>
                  void run(
                    () =>
                      updateMediaAction({
                        id: detail.id,
                        altText: alt,
                        tags: normalizeTags(tagsText),
                      }),
                    "Cambios guardados",
                    () => setDetail(null),
                  )
                }
              >
                Guardar
              </Button>
            </>
          ) : undefined
        }
      >
        {detail ? (
          <>
            <MediaThumbnail item={detail} className="mx-auto max-w-xs" />
            {detail.kind === "video_embed" && detail.provider && detail.externalId ? (
              <a
                href={watchUrl(detail.provider, detail.externalId)}
                rel="noopener noreferrer"
                className="text-center text-base font-semibold text-brand underline"
              >
                Ver el video en {detail.provider === "vimeo" ? "Vimeo" : "YouTube"}
              </a>
            ) : detail.width && detail.height ? (
              <CardText className="text-center text-sm">
                {detail.width} × {detail.height} px
              </CardText>
            ) : null}
            <TextField
              id={`${uid}-alt`}
              label="Descripción (texto alternativo)"
              value={alt}
              onChange={(event) => setAlt(event.target.value)}
              hint="Qué se ve. Lo leen los buscadores y los lectores de pantalla."
            />
            <TextField
              id={`${uid}-tags`}
              label="Etiquetas"
              value={tagsText}
              onChange={(event) => setTagsText(event.target.value)}
              hint="Separadas por coma, por ejemplo: cumples, verano"
            />
            {error ? (
              <p role="alert" className="text-sm font-medium text-danger">
                {error}
              </p>
            ) : null}
          </>
        ) : null}
      </BottomSheet>

      <ConfirmDialog
        open={removing !== null}
        title="Borrar el medio"
        message="Se borra de la biblioteca y no se puede deshacer. Si se usa en una página o un banner, no se borra."
        confirmLabel="Borrar"
        destructive
        pending={pending}
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (!removing) return;
          const target = removing;
          void run(
            () => deleteMediaAction({ id: target.id }),
            "Borrado",
            () => {
              setRemoving(null);
              setDetail(null);
            },
          ).then(() => setRemoving(null));
        }}
      />
    </div>
  );
}
