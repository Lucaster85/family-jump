import * as React from "react";
import { cn } from "./cn";
import { Loader2 } from "./icons";
import { Button } from "./primitives/button";

/** Estado vacío: qué pasa y, si corresponde, qué hacer. */
export function EmptyState({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center gap-2 px-4 py-10 text-center", className)}>
      <p className="text-lg font-semibold text-foreground">{title}</p>
      {description ? (
        <p className="max-w-sm text-base text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

/** Estado de carga. */
export function LoadingState({
  label = "Cargando…",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      className={cn(
        "flex items-center justify-center gap-2 px-4 py-10 text-muted-foreground",
        className,
      )}
    >
      <Loader2 className="size-5 animate-spin" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

/** Estado de error, con la opción de reintentar. Nunca muestra detalles técnicos. */
export function ErrorState({
  title = "No pudimos cargar esto",
  description = "Probá de nuevo en unos segundos.",
  onRetry,
  className,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn("flex flex-col items-center gap-2 px-4 py-10 text-center", className)}
    >
      <p className="text-lg font-semibold text-danger">{title}</p>
      <p className="max-w-sm text-base text-muted-foreground">{description}</p>
      {onRetry ? (
        <Button variant="outline" onClick={onRetry} className="mt-2">
          Reintentar
        </Button>
      ) : null}
    </div>
  );
}
