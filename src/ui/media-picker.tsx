"use client";

import * as React from "react";
import { allTags, filterMedia, type MediaItemView } from "@/core/web/media-view";
import { normalizeText } from "@/core/text";
import { BottomSheet } from "./dialog";
import { MediaGrid } from "./media-grid";
import { Button } from "./primitives/button";
import { SearchBar } from "./search-bar";
import { cn } from "./cn";

/**
 * Selector de medios: el único para elegir una foto o un video en cualquier bloque o banner. Muestra la
 * biblioteca con buscador y etiquetas; `kind` limita a fotos o a videos. Quien lo usa le pasa los
 * medios (los lee de la base) y recibe el elegido.
 */
export function MediaPicker({
  open,
  items,
  kind,
  selectedId,
  title = "Elegir de la biblioteca",
  onChoose,
  onClose,
}: {
  open: boolean;
  items: MediaItemView[];
  kind?: "image" | "video_embed";
  selectedId?: string | null;
  title?: string;
  onChoose: (item: MediaItemView) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = React.useState("");
  const [tag, setTag] = React.useState("");
  const scoped = React.useMemo(
    () => (kind ? items.filter((item) => item.kind === kind) : items),
    [items, kind],
  );
  const shown = filterMedia(scoped, { query, tag }, normalizeText);
  const tags = allTags(scoped);

  return (
    <BottomSheet
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={title}
      footer={
        <Button variant="outline" onClick={onClose}>
          Cancelar
        </Button>
      }
    >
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
              className={cn("min-h-9 px-3 text-sm", tag === entry && "border-brand text-brand")}
              onClick={() => setTag(tag === entry ? "" : entry)}
            >
              {entry}
            </Button>
          ))}
        </div>
      ) : null}
      <div className="max-h-[50dvh] overflow-y-auto">
        <MediaGrid
          items={shown}
          selectedId={selectedId}
          onSelect={onChoose}
          emptyText={
            scoped.length === 0
              ? "Todavía no hay medios en la biblioteca."
              : "No hay nada con esa búsqueda."
          }
        />
      </div>
    </BottomSheet>
  );
}
