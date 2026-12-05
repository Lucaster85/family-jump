import { cn } from "./cn";

/**
 * Colores de las zonas del tablero (etapa 4, A1). La lista de valores vive en el núcleo
 * (`ZONE_COLORS`); acá, solo cómo se pintan.
 */
const ZONE_CLASSES: Record<string, string> = {
  blue: "bg-sky-600",
  green: "bg-emerald-600",
  orange: "bg-orange-500",
  purple: "bg-violet-600",
  pink: "bg-pink-600",
  teal: "bg-teal-600",
};

/** Clase de fondo del color de una zona. */
export function zoneColorClass(color: string): string {
  return ZONE_CLASSES[color] ?? ZONE_CLASSES.blue;
}

/** Punto de color de una zona, con su nombre para lectores de pantalla si se pasa. */
export function ZoneSwatch({
  color,
  label,
  className,
}: {
  color: string;
  label?: string;
  className?: string;
}) {
  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn("inline-block size-4 shrink-0 rounded-full", zoneColorClass(color), className)}
    />
  );
}
