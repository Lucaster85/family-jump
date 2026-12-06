"use client";

import * as React from "react";
import { cn } from "./cn";

/** "Actualizado hace 5 s", "hace 2 min". */
export function updatedText(updatedAt: number | null, now: number): string {
  if (updatedAt === null) return "Cargando…";
  const seconds = Math.max(0, Math.round((now - updatedAt) / 1000));
  if (seconds < 60) return `Actualizado hace ${seconds} s`;
  return `Actualizado hace ${Math.round(seconds / 60)} min`;
}

/**
 * El único indicador de las pantallas en vivo (`02`, 5.d): cuándo se actualizó y, si no puede, la franja
 * **"Sin conexión: lo que ves puede estar viejo"**.
 */
export function LiveStatus({
  updatedAt,
  offline,
  className,
}: {
  updatedAt: number | null;
  offline: boolean;
  className?: string;
}) {
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {offline ? (
        <p
          role="alert"
          className="rounded-ui bg-danger px-3 py-2 text-base font-semibold text-white"
        >
          Sin conexión: lo que ves puede estar viejo
        </p>
      ) : null}
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {updatedText(updatedAt, now)}
      </p>
    </div>
  );
}
