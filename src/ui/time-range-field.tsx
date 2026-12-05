"use client";

import { CheckboxField } from "./checkbox-field";
import { cn } from "./cn";
import { TextField } from "./text-field";

/**
 * Desde y hasta en un renglón (horas "HH:MM"). Con `allDay`, suma "Todo el día": prendido, las dos horas
 * quedan vacías. El único campo de franja horaria del sistema (horarios, días especiales, reglas de
 * precio y promociones).
 */
export function TimeRangeField({
  id,
  label,
  fromLabel = "Desde",
  toLabel = "Hasta",
  from,
  to,
  onChange,
  allDay,
  defaultRange = { from: "10:00", to: "18:00" },
  error,
  hint,
  className,
}: {
  id: string;
  /** Título del grupo (opcional). */
  label?: string;
  fromLabel?: string;
  toLabel?: string;
  from: string;
  to: string;
  onChange: (from: string, to: string) => void;
  /** Ofrece "Todo el día" (sin horas). */
  allDay?: boolean;
  /** Las horas que se proponen al apagar "Todo el día". */
  defaultRange?: { from: string; to: string };
  error?: string;
  hint?: string;
  className?: string;
}) {
  const isAllDay = Boolean(allDay) && from === "" && to === "";
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {label ? <p className="text-base font-medium">{label}</p> : null}
      {allDay ? (
        <CheckboxField
          id={`${id}-all-day`}
          label="Todo el día"
          checked={isAllDay}
          onCheckedChange={(checked) =>
            checked ? onChange("", "") : onChange(defaultRange.from, defaultRange.to)
          }
        />
      ) : null}
      {!isAllDay ? (
        <div className="grid grid-cols-2 gap-3">
          <TextField
            id={`${id}-from`}
            label={fromLabel}
            type="time"
            value={from}
            onChange={(event) => onChange(event.target.value, to)}
          />
          <TextField
            id={`${id}-to`}
            label={toLabel}
            type="time"
            value={to}
            onChange={(event) => onChange(from, event.target.value)}
          />
        </div>
      ) : null}
      {hint && !error ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
      {error ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
