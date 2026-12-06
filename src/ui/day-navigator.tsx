"use client";

import * as React from "react";
import { Button } from "./primitives/button";
import { ChevronLeft, ChevronRight } from "./icons";
import { DateField } from "./date-field";

const DAY_NAMES = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

function shift(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** "Miércoles 03/03". */
export function dayLabel(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${DAY_NAMES[weekday]} ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
}

/**
 * Fecha con flechas "Día anterior" y "Día siguiente", "Hoy" y el campo de fecha al tocarla (etapa 4, 4.7).
 */
export function DayNavigator({
  id,
  value,
  today,
  onChange,
}: {
  id: string;
  value: string;
  today: string;
  onChange: (date: string) => void;
}) {
  const [picking, setPicking] = React.useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        variant="outline"
        aria-label="Día anterior"
        onClick={() => onChange(shift(value, -1))}
      >
        <ChevronLeft className="size-5" aria-hidden />
      </Button>
      {picking ? (
        <DateField
          id={id}
          label="Fecha"
          value={value}
          autoFocus
          onBlur={() => setPicking(false)}
          onChange={(event) => {
            if (event.target.value) onChange(event.target.value);
            setPicking(false);
          }}
        />
      ) : (
        <Button
          variant="ghost"
          className="min-w-36 text-lg font-semibold"
          aria-label={`Elegir otra fecha (${dayLabel(value)})`}
          onClick={() => setPicking(true)}
        >
          {dayLabel(value)}
        </Button>
      )}
      <Button
        variant="outline"
        aria-label="Día siguiente"
        onClick={() => onChange(shift(value, 1))}
      >
        <ChevronRight className="size-5" aria-hidden />
      </Button>
      {value !== today ? (
        <Button variant="outline" onClick={() => onChange(today)}>
          Hoy
        </Button>
      ) : null}
    </div>
  );
}
