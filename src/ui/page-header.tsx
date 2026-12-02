import Link from "next/link";
import * as React from "react";
import { cn } from "./cn";
import { CircleHelp } from "./icons";

/** Dirección del tema de ayuda del sistema interno (el centro de ayuda llega en P16). */
export function helpHref(topic: string): string {
  return `/admin/ayuda/${topic}`;
}

/**
 * Encabezado de toda pantalla del sistema interno: título, una acción principal clara
 * y el botón de ayuda que abre el tema de esa pantalla.
 */
export function PageHeader({
  title,
  description,
  action,
  helpTopic,
  className,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  helpTopic?: string;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "flex flex-col gap-3 pb-4 sm:flex-row sm:items-start sm:justify-between",
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex items-center gap-2">
          {/* Un nombre largo sin espacios se corta: nunca ensancha la pantalla ni tapa la ayuda. */}
          <h1 className="min-w-0 text-2xl font-bold text-foreground [overflow-wrap:anywhere]">
            {title}
          </h1>
          {helpTopic ? (
            <Link
              href={helpHref(helpTopic)}
              aria-label={`Ayuda sobre ${title}`}
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
            >
              <CircleHelp className="size-6" aria-hidden="true" />
            </Link>
          ) : null}
        </div>
        {description ? <p className="text-base text-muted-foreground">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}
