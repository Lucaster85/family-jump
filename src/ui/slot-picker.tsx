"use client";

import { cn } from "./cn";
import { OCCUPANCY_CLASSES, type OccupancyStatus } from "./occupancy-bar";

export interface SlotOption {
  /** Valor que se elige (por ejemplo, el inicio en ISO). */
  value: string;
  /** "15:00". */
  time: string;
  status: OccupancyStatus;
  sellable: boolean;
  /** "Quedan 3" o el motivo por el que no se vende ("Ya empezó"). */
  note?: string | null;
  /** Precio de esa hora, si se pasa ("$ 20.000"). */
  price?: string | null;
}

/**
 * Las horas de un día como botones con su color, "Quedan N" y, si se le pasa, el precio de cada hora;
 * las que no se venden, deshabilitadas con el motivo (etapa 4, 4.7).
 */
export function SlotPicker({
  options,
  value,
  onChange,
  label = "Hora",
}: {
  options: SlotOption[];
  value: string | null;
  onChange: (value: string) => void;
  label?: string;
}) {
  if (options.length === 0)
    return <p className="text-base text-muted-foreground">No hay turnos ese día.</p>;
  return (
    <ul aria-label={label} className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <li key={option.value}>
            <button
              type="button"
              aria-pressed={selected}
              disabled={!option.sellable}
              onClick={() => onChange(option.value)}
              className={cn(
                "flex min-h-14 w-full flex-col items-center justify-center rounded-ui border-2 px-1 py-1 text-center",
                selected ? "border-brand bg-brand/10" : "border-border bg-background",
                !option.sellable && "cursor-not-allowed opacity-60",
              )}
            >
              <span className="flex items-center gap-1 text-base font-semibold">
                <span
                  aria-hidden
                  className={cn(
                    "inline-block size-2.5 rounded-full",
                    OCCUPANCY_CLASSES[option.status],
                  )}
                />
                {option.time}
              </span>
              {option.price ? <span className="text-sm">{option.price}</span> : null}
              {option.note ? (
                <span className="text-xs text-muted-foreground">{option.note}</span>
              ) : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
