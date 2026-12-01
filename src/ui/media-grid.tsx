"use client";

import * as React from "react";
import type { MediaItemView } from "@/core/web/media-view";
import { cn } from "./cn";
import * as icons from "./icons";

/** Miniatura de un medio: la foto, o un ícono de video (los videos no cargan nada de YouTube ni de Vimeo). */
export function MediaThumbnail({ item, className }: { item: MediaItemView; className?: string }) {
  return (
    <div
      className={cn(
        "relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-ui bg-muted",
        className,
      )}
    >
      {item.kind === "image" && item.thumbnailUrl ? (
        // Los medios viven en un origen público aparte (R2): no pasan por el optimizador de imágenes.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={item.thumbnailUrl}
          alt={item.altText}
          loading="lazy"
          className="size-full object-cover"
        />
      ) : (
        <div className="flex flex-col items-center gap-1 text-muted-foreground">
          <icons.Video className="size-8" aria-hidden />
          <span className="text-sm font-semibold">
            {item.provider === "vimeo" ? "Vimeo" : "YouTube"}
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * Grilla de medios para elegir uno (la biblioteca y el selector de las pantallas de contenido).
 * Cada medio es un botón con su texto alternativo como nombre.
 */
export function MediaGrid({
  items,
  selectedId,
  onSelect,
  emptyText = "Todavía no hay medios.",
}: {
  items: MediaItemView[];
  selectedId?: string | null;
  onSelect: (item: MediaItemView) => void;
  emptyText?: string;
}) {
  if (items.length === 0) {
    return <p className="py-6 text-center text-base text-muted-foreground">{emptyText}</p>;
  }
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {items.map((item) => (
        <li key={item.id}>
          <button
            type="button"
            onClick={() => onSelect(item)}
            aria-pressed={selectedId === item.id}
            aria-label={
              item.altText ||
              (item.kind === "video_embed" ? "Video sin descripción" : "Imagen sin descripción")
            }
            className={cn(
              "flex w-full flex-col gap-1 rounded-ui border-2 p-1 text-left hover:bg-muted",
              selectedId === item.id ? "border-brand" : "border-transparent",
            )}
          >
            <MediaThumbnail item={item} />
            <span className="line-clamp-2 min-h-10 px-1 text-sm text-muted-foreground">
              {item.altText || "Sin descripción"}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
