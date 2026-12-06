"use client";

import * as React from "react";
import { DateField, FoldSection, HeatGrid, dayLabel, type OccupancyStatus } from "@/ui";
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
      occupied: number;
      outsideHours: boolean;
      status: OccupancyStatus;
    }[];
  }[];
}

/**
 * "Ver los turnos de una semana" de una zona (plan de la etapa 4, pasos RS2 y RS5): por día, cada turno con
 * sus lugares (ocupados de los que se venden), en la grilla de la semana (`HeatGrid`).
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
      <HeatGrid
        label="Turnos de la semana"
        rows={view.days.map((day) => ({
          date: day.date,
          label: dayLabel(day.date),
          cells: day.slots.map((slot) => ({
            time: slot.time,
            status: slot.status,
            value: `${slot.occupied}/${slot.capacity - slot.blockedSeats}`,
          })),
        }))}
      />
    </FoldSection>
  );
}
