"use client";

import * as React from "react";
import { DateField, FoldSection } from "@/ui";
import { getSlotsPreviewAction } from "../actions/block-actions";

export interface SlotsPreviewView {
  weekStart: string;
  days: {
    date: string;
    slots: {
      id: string;
      time: string;
      range: string;
      capacity: number;
      blockedSeats: number;
      outsideHours: boolean;
    }[];
  }[];
}

const DAY_NAMES = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const dm = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

/**
 * "Ver las franjas de una semana" de una zona (plan de la etapa 4, paso RS2): por día, cada turno con su
 * horario y su capacidad. En RS5 la reemplaza `HeatGrid`.
 */
export function SlotsPreview({
  zoneId,
  initial,
  today,
}: {
  zoneId: string;
  initial: SlotsPreviewView;
  today: string;
}) {
  const uid = React.useId();
  const [date, setDate] = React.useState(today);
  const [view, setView] = React.useState(initial);
  const [error, setError] = React.useState<string>();

  async function load(next: string) {
    setDate(next);
    if (!next) return;
    const result = await getSlotsPreviewAction({ zoneId, date: next });
    if (!result.ok) return setError(result.message);
    setError(undefined);
    setView(result.data);
  }

  return (
    <FoldSection title="Ver los turnos de una semana">
      <DateField
        id={`${uid}-week`}
        label="Semana del"
        value={date}
        onChange={(event) => void load(event.target.value)}
      />
      {error ? (
        <p role="alert" className="text-base font-medium text-danger">
          {error}
        </p>
      ) : null}
      <ul className="flex flex-col gap-3" aria-label="Turnos de la semana">
        {view.days.map((day, index) => (
          <li key={day.date} className="flex flex-col gap-1">
            <p className="font-semibold">
              {DAY_NAMES[index]} {dm(day.date)}
            </p>
            {day.slots.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sin turnos (cerrado).</p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {day.slots.map((slot) => (
                  <li
                    key={slot.id}
                    className="rounded-ui border border-border px-2 py-1 text-sm"
                    title={slot.range}
                  >
                    {slot.time} · {slot.capacity - slot.blockedSeats}
                    {slot.blockedSeats > 0 ? ` de ${slot.capacity}` : ""}
                    {slot.outsideHours ? " · fuera de horario" : ""}
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </FoldSection>
  );
}
