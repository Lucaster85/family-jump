"use client";

import { cn } from "./cn";
import { Button } from "./primitives/button";

/** Menos / número / más, con mínimo y máximo y botones de 44 px (etapa 4, 4.7). */
export function QuantityStepper({
  label,
  value,
  onChange,
  min = 0,
  max = 99,
  className,
}: {
  /** Nombre de lo que se cuenta: los botones dicen "Sumar 1 hora" y "Restar 1 hora". */
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-2", className)} role="group" aria-label={label}>
      <Button
        variant="outline"
        className="size-11 p-0 text-xl"
        aria-label={`Restar ${label}`}
        disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - 1))}
      >
        −
      </Button>
      <output aria-live="polite" className="min-w-8 text-center text-xl font-semibold">
        {value}
      </output>
      <Button
        variant="outline"
        className="size-11 p-0 text-xl"
        aria-label={`Sumar ${label}`}
        disabled={value >= max}
        onClick={() => onChange(Math.min(max, value + 1))}
      >
        +
      </Button>
    </div>
  );
}
