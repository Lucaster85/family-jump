import * as React from "react";
import type { MediaItemView } from "@/core/web/media-view";
import { safeLink } from "@/core/web/links-rich";
import { cn } from "../cn";
import { PillLink } from "./pill-link";

/** Un banner listo para dibujar: con las fotos ya resueltas. */
export interface BannerView {
  text: string;
  buttonText: string;
  buttonHref: string;
  desktop: MediaItemView | null;
  mobile: MediaItemView | null;
}

const srcSet = (media: MediaItemView) =>
  media.sources.map((source) => `${source.url} ${source.width}w`).join(", ");

/**
 * Banner promocional de la web. Con imagen para celular y para escritorio (`<picture>`: cada pantalla baja
 * la suya), el texto encima y un botón opcional; sin imagen, una franja del color de la marca.
 * `layout` fuerza uno de los dos diseños (la vista previa del administrador); sin él, es responsive.
 */
export function PublicBanner({
  banner,
  layout,
  label = "Promoción",
}: {
  banner: BannerView;
  layout?: "mobile" | "desktop";
  label?: string;
}) {
  const href = safeLink(banner.buttonHref);
  const hasImage = Boolean(banner.desktop?.fullUrl || banner.mobile?.fullUrl);
  const mobile = banner.mobile ?? banner.desktop;
  const desktop = banner.desktop ?? banner.mobile;
  const shown = layout === "desktop" ? desktop : layout === "mobile" ? mobile : mobile;

  return (
    <aside
      aria-label={label}
      className="relative isolate w-full overflow-hidden bg-accent text-accent-foreground"
    >
      {hasImage && shown?.fullUrl ? (
        <>
          <picture>
            {!layout && desktop?.fullUrl ? (
              <source media="(min-width: 768px)" srcSet={srcSet(desktop) || desktop.fullUrl} />
            ) : null}
            {/* Los medios viven en un origen público aparte (R2): no pasan por el optimizador de imágenes. */}
            <img
              src={shown.fullUrl}
              srcSet={layout ? undefined : mobile ? srcSet(mobile) || undefined : undefined}
              alt=""
              className="absolute inset-0 -z-10 size-full object-cover"
            />
          </picture>
          <div aria-hidden className="absolute inset-0 -z-10 bg-black/40" />
        </>
      ) : null}
      <div
        className={cn(
          "mx-auto flex w-full max-w-5xl flex-wrap items-center gap-3 px-4 py-3",
          hasImage && "min-h-24 py-6 text-white",
          layout === "mobile" ? "flex-col items-start" : layout === "desktop" ? "justify-between" : "justify-between",
        )}
      >
        {banner.text ? (
          <p className={cn("text-lg font-extrabold leading-tight text-balance", hasImage && "sm:text-2xl")}>
            {banner.text}
          </p>
        ) : null}
        {banner.buttonText && href ? (
          <PillLink href={href} tone="light">
            {banner.buttonText}
          </PillLink>
        ) : null}
      </div>
    </aside>
  );
}
