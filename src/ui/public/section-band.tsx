import * as React from "react";
import { cn } from "../cn";

/**
 * Franja de color que separa secciones de la web, con un borde superior curvo como recurso gráfico
 * propio (CSS puro: sin imágenes ni formas de terceros).
 */
export function SectionBand({
  tone = "accent",
  className,
  children,
}: {
  tone?: "accent" | "brand";
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "relative w-full overflow-hidden",
        tone === "accent" ? "bg-accent text-accent-foreground" : "bg-brand text-brand-foreground",
        className,
      )}
    >
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 h-3 rounded-b-[100%] bg-background sm:h-4"
      />
      <div className="mx-auto w-full max-w-5xl px-4 pb-6 pt-8 sm:pb-8 sm:pt-10">{children}</div>
    </div>
  );
}
