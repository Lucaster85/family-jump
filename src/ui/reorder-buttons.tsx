"use client";

import { cn } from "./cn";
import { ChevronDown, ChevronUp } from "./icons";
import { Button } from "./primitives/button";

export type ReorderDirection = "up" | "down";

/**
 * Devuelve una copia de la lista con el elemento `index` movido un lugar hacia arriba o hacia abajo.
 * En un extremo devuelve la lista igual (no hay adónde moverlo).
 */
export function moveItem<T>(list: readonly T[], index: number, direction: ReorderDirection): T[] {
  const target = direction === "up" ? index - 1 : index + 1;
  const next = [...list];
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) return next;
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

export interface ReorderButtonsProps {
  /**
   * Cómo se nombra el elemento en los botones accesibles: "Subir {name}" y "Bajar {name}" (por ejemplo,
   * `la sección Cumpleaños`, `el bloque 2`, `Entradas`).
   */
  name: string;
  /** Lugar del elemento en su lista (desde 0) y cuántos hay: en los extremos, el botón no se puede usar. */
  index: number;
  count: number;
  /** Mientras se guarda, ninguno de los dos se puede usar (evita el doble toque). */
  disabled?: boolean;
  onMove: (direction: ReorderDirection) => void;
  className?: string;
}

/**
 * Subir y bajar un elemento de una lista. Es el **único** control para reordenar del sistema (plan de la
 * etapa 3, punto 9 de 2.3): toda lista ordenable lo usa, con la misma estética y el mismo funcionamiento.
 */
export function ReorderButtons({
  name,
  index,
  count,
  disabled = false,
  onMove,
  className,
}: ReorderButtonsProps) {
  return (
    <div className={cn("flex gap-2", className)}>
      <Button
        variant="outline"
        size="icon"
        aria-label={`Subir ${name}`}
        disabled={disabled || index <= 0}
        onClick={() => onMove("up")}
      >
        <ChevronUp className="size-5" aria-hidden />
      </Button>
      <Button
        variant="outline"
        size="icon"
        aria-label={`Bajar ${name}`}
        disabled={disabled || index >= count - 1}
        onClick={() => onMove("down")}
      >
        <ChevronDown className="size-5" aria-hidden />
      </Button>
    </div>
  );
}
