"use client";

import Link from "next/link";
import * as React from "react";
import { cn } from "../cn";
import * as icons from "../icons";
import { PillLink } from "./pill-link";

export interface PublicNavItem {
  label: string;
  href: string;
}

/**
 * Cabecera fija de la web: logo a la izquierda, menú a la derecha y el botón de reservar como píldora.
 * En celular el menú se abre a pantalla completa.
 */
export function PublicHeader({
  brandName,
  logoUrl,
  menu,
  bookingUrl,
}: {
  brandName: string;
  logoUrl: string | null;
  menu: PublicNavItem[];
  bookingUrl: string | null;
}) {
  const [open, setOpen] = React.useState(false);
  const panelId = React.useId();

  React.useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Sin `backdrop-blur`: un filtro vuelve "contenedor" al encabezado y el menú a pantalla completa
  // (fixed) se achicaría al alto de la cabecera.
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background">
      <div className="mx-auto flex h-16 w-full max-w-5xl items-center gap-3 px-4">
        <Link href="/" className="flex min-h-11 items-center gap-2 text-lg font-extrabold text-brand">
          {logoUrl ? (
            // Los medios viven en un origen público aparte (R2): no pasan por el optimizador de imágenes.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt={brandName} className="h-10 w-auto" />
          ) : (
            <span>{brandName}</span>
          )}
        </Link>

        <nav aria-label="Principal" className="ml-auto hidden items-center gap-1 md:flex">
          {menu.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="flex min-h-11 items-center rounded-ui px-3 text-base font-semibold hover:bg-muted"
            >
              {item.label}
            </Link>
          ))}
          {bookingUrl ? <PillLink href={bookingUrl}>Reservar</PillLink> : null}
        </nav>

        <div className="ml-auto flex items-center gap-2 md:hidden">
          {bookingUrl ? <PillLink href={bookingUrl}>Reservar</PillLink> : null}
          <button
            type="button"
            className="flex size-11 items-center justify-center rounded-ui hover:bg-muted"
            aria-label={open ? "Cerrar el menú" : "Abrir el menú"}
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <icons.X className="size-6" /> : <icons.Menu className="size-6" />}
          </button>
        </div>
      </div>

      <div
        id={panelId}
        hidden={!open}
        className={cn(
          "fixed inset-x-0 bottom-0 top-16 overflow-y-auto bg-background md:hidden",
          !open && "hidden",
        )}
      >
        <nav aria-label="Menú del celular" className="flex flex-col gap-1 p-4">
          {menu.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              className="flex min-h-14 items-center rounded-ui px-3 text-xl font-bold hover:bg-muted"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
