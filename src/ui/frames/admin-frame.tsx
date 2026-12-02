"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import * as React from "react";
import { cn } from "../cn";
import { BottomSheet } from "../dialog";
import * as iconSet from "../icons";
import { Ellipsis } from "../icons";
import type { ComponentType } from "react";
import { ToastProvider } from "../toast";

export interface NavItem {
  href: string;
  label: string;
  /** Un componente de ícono (solo desde componentes de cliente)... */
  icon?: ComponentType<{ className?: string }>;
  /** ...o el nombre de un ícono de `src/ui/icons.ts` (para armar el menú desde el servidor). */
  iconName?: string;
}

function iconOf(item: NavItem): ComponentType<{ className?: string }> {
  if (item.icon) return item.icon;
  const found = item.iconName
    ? (iconSet as unknown as Record<string, ComponentType<{ className?: string }>>)[item.iconName]
    : undefined;
  return found ?? iconSet.Home;
}

/** Cuántas secciones entran en la barra inferior del celular antes de pasar a "Más". */
export const MAX_BOTTOM_ITEMS = 5;

/** Reparte las secciones: hasta cinco en la barra inferior; si hay más, cuatro y el resto en "Más". */
export function splitNavItems<T>(items: T[]): { primary: T[]; more: T[] } {
  if (items.length <= MAX_BOTTOM_ITEMS) return { primary: items, more: [] };
  return { primary: items.slice(0, MAX_BOTTOM_ITEMS - 1), more: items.slice(MAX_BOTTOM_ITEMS - 1) };
}

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Marco del sistema interno (`/admin`). En celular: barra inferior con hasta cinco secciones y un
 * menú "Más". En escritorio: barra lateral. El menú se arma con los permisos de quien opera (P14).
 */
export function AdminFrame({
  items,
  brandName,
  children,
}: {
  items: NavItem[];
  brandName: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = React.useState(false);
  const { primary, more } = splitNavItems(items);

  return (
    <ToastProvider>
      <div className="flex min-h-dvh">
        <aside className="hidden w-60 shrink-0 flex-col gap-1 border-r border-border bg-muted p-3 md:flex">
          <p className="px-3 py-3 text-lg font-bold text-foreground">{brandName}</p>
          <nav aria-label="Principal" className="flex flex-col gap-1">
            {items.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive(pathname, item.href) ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-ui px-3 text-base font-medium text-foreground hover:bg-background",
                  isActive(pathname, item.href) && "bg-background font-semibold shadow-sm",
                )}
              >
                {React.createElement(iconOf(item), { className: "size-5" })}
                {item.label}
              </Link>
            ))}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-4 md:px-8 md:pb-8 md:pt-8">
            {children}
          </main>
        </div>

        <nav
          aria-label="Principal"
          className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-background md:hidden"
        >
          {primary.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(pathname, item.href) ? "page" : undefined}
              className={cn(
                // min-w-0: una etiqueta larga ("Instituciones") se recorta en vez de ensanchar la página.
                "flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-0.5 text-xs font-medium text-muted-foreground",
                isActive(pathname, item.href) && "text-brand",
              )}
            >
              {React.createElement(iconOf(item), { className: "size-6 shrink-0" })}
              <span className="max-w-full truncate">{item.label}</span>
            </Link>
          ))}
          {more.length > 0 ? (
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              className="flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium text-muted-foreground"
            >
              <Ellipsis className="size-6" aria-hidden="true" />
              Más
            </button>
          ) : null}
        </nav>

        <BottomSheet open={moreOpen} onOpenChange={setMoreOpen} title="Más">
          <nav aria-label="Más secciones" className="flex flex-col">
            {more.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMoreOpen(false)}
                className="flex min-h-12 items-center gap-3 rounded-ui px-3 text-base font-medium hover:bg-muted"
              >
                {React.createElement(iconOf(item), { className: "size-5" })}
                {item.label}
              </Link>
            ))}
          </nav>
        </BottomSheet>
      </div>
    </ToastProvider>
  );
}
