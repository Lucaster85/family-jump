import * as React from "react";
import { cn } from "./cn";

/**
 * Sección plegada: lo que se usa poco queda escondido hasta que se toca su título (el IVA de un
 * producto, un historial). La única sección plegable del sistema.
 */
export function FoldSection({
  title,
  defaultOpen = false,
  className,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <details className={cn("rounded-ui border border-border p-3", className)} open={defaultOpen}>
      <summary className="min-h-11 cursor-pointer content-center font-medium">{title}</summary>
      <div className="flex flex-col gap-3 pt-2">{children}</div>
    </details>
  );
}
