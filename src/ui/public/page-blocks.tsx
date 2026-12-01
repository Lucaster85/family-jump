import * as React from "react";
import { embedUrl, type MediaItemView } from "@/core/web/media-view";
import type { Block } from "@/core/web/blocks";
import { safeLink } from "@/core/web/links-rich";
import { RichText } from "../rich-text";
import { PillLink } from "./pill-link";

export type MediaMap = Record<string, MediaItemView>;

const text = (value: unknown) => (typeof value === "string" ? value : "");

/** Foto con todos sus tamaños, para que el celular baje la más chica. */
function Picture({
  media,
  className,
  sizes,
  eager,
}: {
  media: MediaItemView;
  className?: string;
  sizes: string;
  eager?: boolean;
}) {
  if (!media.fullUrl) return null;
  const srcSet = media.sources.map((source) => `${source.url} ${source.width}w`).join(", ");
  // Los medios viven en un origen público aparte (R2): no pasan por el optimizador de imágenes.
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={media.fullUrl}
      srcSet={srcSet || undefined}
      sizes={sizes}
      alt={media.altText}
      width={media.width ?? undefined}
      height={media.height ?? undefined}
      loading={eager ? "eager" : "lazy"}
      className={className}
    />
  );
}

function VideoEmbed({ media }: { media: MediaItemView }) {
  if (!media.provider || !media.externalId) return null;
  return (
    <div className="aspect-video w-full overflow-hidden rounded-ui bg-black">
      <iframe
        src={embedUrl(media.provider, media.externalId)}
        title={media.altText || "Video"}
        loading="lazy"
        allow="fullscreen; picture-in-picture"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        sandbox="allow-scripts allow-same-origin allow-presentation"
        className="size-full border-0"
      />
    </div>
  );
}

function HeroBlock({ data, media }: { data: Block["data"]; media: MediaMap }) {
  const item = typeof data.mediaId === "string" ? media[data.mediaId] : undefined;
  const image = item?.kind === "image" ? item : undefined;
  const video = item?.kind === "video_embed" ? item : undefined;
  const target = safeLink(text(data.buttonTarget));
  return (
    <section className="relative isolate w-full overflow-hidden bg-brand text-brand-foreground">
      {image ? (
        <>
          <Picture
            media={image}
            sizes="100vw"
            eager
            className="absolute inset-0 -z-10 size-full object-cover"
          />
          <div aria-hidden className="absolute inset-0 -z-10 bg-black/45" />
        </>
      ) : null}
      <div className="mx-auto flex w-full max-w-5xl flex-col items-start gap-4 px-4 py-14 sm:py-24">
        <h1 className="text-4xl font-extrabold tracking-tight text-balance sm:text-6xl">
          {text(data.title)}
        </h1>
        {text(data.subtitle) ? (
          <p className="max-w-2xl text-lg sm:text-xl">{text(data.subtitle)}</p>
        ) : null}
        {text(data.buttonText) && target ? (
          <PillLink href={target} tone="light" className="min-h-14 px-8 text-lg">
            {text(data.buttonText)}
          </PillLink>
        ) : null}
        {video ? (
          <div className="mt-4 w-full max-w-3xl">
            <VideoEmbed media={video} />
          </div>
        ) : null}
      </div>
    </section>
  );
}

function TextBlock({ data }: { data: Block["data"] }) {
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-3 px-4 py-8">
      {text(data.heading) ? (
        <h2 className="text-2xl font-extrabold text-brand sm:text-3xl">{text(data.heading)}</h2>
      ) : null}
      <RichText>{text(data.body)}</RichText>
    </section>
  );
}

function ImageBlock({ data, media }: { data: Block["data"]; media: MediaMap }) {
  const item = typeof data.mediaId === "string" ? media[data.mediaId] : undefined;
  if (!item || item.kind !== "image") return null;
  const target = safeLink(text(data.linkTarget));
  const picture = (
    <Picture
      media={item}
      sizes="(min-width: 1024px) 960px, 100vw"
      className="h-auto w-full rounded-ui object-cover"
    />
  );
  return (
    <figure className="mx-auto flex w-full max-w-5xl flex-col gap-2 px-4 py-6">
      {target ? <a href={target}>{picture}</a> : picture}
      {text(data.caption) ? (
        <figcaption className="text-center text-sm text-muted-foreground">
          {text(data.caption)}
        </figcaption>
      ) : null}
    </figure>
  );
}

/**
 * Dibuja los bloques de una página de la web. Recibe bloques ya validados y migrados, y los medios que usan
 * (resueltos en el servidor). Un bloque con un medio que ya no existe se omite sin romper la página.
 */
export function PageBlocks({ blocks, media }: { blocks: readonly Block[]; media: MediaMap }) {
  return (
    <>
      {blocks.map((block) => {
        switch (block.type) {
          case "hero":
            return <HeroBlock key={block.id} data={block.data} media={media} />;
          case "text":
            return <TextBlock key={block.id} data={block.data} />;
          case "image":
            return <ImageBlock key={block.id} data={block.data} media={media} />;
          default:
            return null;
        }
      })}
    </>
  );
}
