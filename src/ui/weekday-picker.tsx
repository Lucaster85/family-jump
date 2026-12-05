"use client";

import { cn } from "./cn";
import { Button } from "./primitives/button";

const DAYS = [
  { digit: "1", short: "L", name: "Lunes" },
  { digit: "2", short: "M", name: "Martes" },
  { digit: "3", short: "X", name: "Miércoles" },
  { digit: "4", short: "J", name: "Jueves" },
  { digit: "5", short: "V", name: "Viernes" },
  { digit: "6", short: "S", name: "Sábado" },
  { digit: "7", short: "D", name: "Domingo" },
] as const;

const SHORTCUTS = [
  { label: "Lunes a viernes", value: "12345" },
  { label: "Fin de semana", value: "67" },
  { label: "Todos", value: "1234567" },
] as const;

/** Ordena los dígitos y saca repetidos: el formato de `weekdays` (1 = lunes … 7 = domingo). */
export function normalizeWeekdays(value: string): string {
  return [...new Set(value.split(""))]
    .filter((d) => /[1-7]/.test(d))
    .sort()
    .join("");
}

/**
 * Días de la semana: siete botones redondos L M X J V S D que se prenden y apagan, con los atajos
 * "Lunes a viernes", "Fin de semana" y "Todos". El único selector de días del sistema.
 */
export function WeekdayPicker({
  id,
  label = "Días",
  value,
  onChange,
  error,
  hint,
  className,
}: {
  id: string;
  label?: string;
  /** Dígitos de los días prendidos ("1234"). */
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  className?: string;
}) {
  const toggle = (digit: string) =>
    onChange(normalizeWeekdays(value.includes(digit) ? value.replace(digit, "") : value + digit));
  return (
    <fieldset
      className={cn("flex flex-col gap-2", className)}
      aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
    >
      <legend className="mb-1 text-base font-medium">{label}</legend>
      <div className="flex flex-wrap gap-1">
        {DAYS.map((day) => {
          const on = value.includes(day.digit);
          return (
            <button
              key={day.digit}
              type="button"
              aria-pressed={on}
              aria-label={day.name}
              onClick={() => toggle(day.digit)}
              className={cn(
                "size-11 rounded-full border text-base font-semibold transition-colors",
                on
                  ? "border-brand bg-brand text-brand-foreground"
                  : "border-border bg-background text-foreground hover:bg-muted",
              )}
            >
              {day.short}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-2">
        {SHORTCUTS.map((shortcut) => (
          <Button
            key={shortcut.value}
            variant="ghost"
            className="min-h-9 px-2 text-sm"
            onClick={() => onChange(shortcut.value)}
          >
            {shortcut.label}
          </Button>
        ))}
      </div>
      {hint && !error ? (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
