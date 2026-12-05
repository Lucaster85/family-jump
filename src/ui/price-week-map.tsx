"use client";

import * as React from "react";
import { formatMoney, compareMoney } from "../core/money";
import { cn } from "./cn";

export interface PriceMapSegment {
  from: number;
  to: number;
  price: string;
  source: "rule" | "variant" | "base";
  ruleName: string | null;
}

export interface PriceMapDay {
  date: string;
  weekday: number;
  holidayName: string | null;
  segments: PriceMapSegment[];
}

const DAY_NAMES = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
// Del precio más bajo al más alto: más claro a más oscuro.
const SHADES = [
  "bg-sky-100 text-sky-950",
  "bg-sky-200 text-sky-950",
  "bg-sky-300 text-sky-950",
  "bg-sky-500 text-white",
  "bg-sky-700 text-white",
  "bg-sky-900 text-white",
];

const hhmm = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

/** De dónde sale el precio de un tramo, en palabras: "Regla «Viernes»" o "Precio base". */
export function segmentSource(segment: PriceMapSegment): string {
  if (segment.source === "rule") return `Regla «${segment.ruleName ?? ""}»`;
  return segment.source === "variant" ? "Precio de la modalidad" : "Precio base";
}

/**
 * Mapa de precios de la semana (R10): una barra por día, partida en tramos de color según el precio y
 * con el precio escrito. Tocar un tramo dice de dónde sale. En celular, cada barra ocupa el ancho.
 */
export function PriceWeekMap({
  days,
  hours,
}: {
  days: PriceMapDay[];
  hours: { start: number; end: number };
}) {
  const [selected, setSelected] = React.useState<{ date: string; index: number } | null>(null);
  const prices = [...new Set(days.flatMap((d) => d.segments.map((s) => s.price)))].sort(
    compareMoney,
  );
  const shade = (price: string) =>
    SHADES[
      Math.min(
        SHADES.length - 1,
        Math.round((prices.indexOf(price) * (SHADES.length - 1)) / Math.max(1, prices.length - 1)),
      )
    ];
  const span = Math.max(1, hours.end - hours.start);

  return (
    <ol className="flex flex-col gap-3" aria-label="Precios de la semana">
      {days.map((day) => {
        const chosen = selected?.date === day.date ? day.segments[selected.index] : undefined;
        return (
          <li key={day.date} className="flex flex-col gap-1">
            <p className="text-base font-semibold">
              {DAY_NAMES[day.weekday - 1]} {day.date.slice(8, 10)}/{day.date.slice(5, 7)}
              {day.holidayName ? (
                <span className="ml-2 text-sm font-medium text-amber-800">
                  Feriado: {day.holidayName}
                </span>
              ) : null}
            </p>
            <div className="flex h-12 w-full overflow-hidden rounded-ui border border-border">
              {day.segments.map((segment, index) => (
                <button
                  key={`${segment.from}-${segment.to}`}
                  type="button"
                  style={{ width: `${((segment.to - segment.from) / span) * 100}%` }}
                  className={cn(
                    "flex min-w-0 items-center justify-center overflow-hidden border-r border-background px-1 text-sm font-semibold last:border-r-0",
                    shade(segment.price),
                    selected?.date === day.date &&
                      selected.index === index &&
                      "ring-2 ring-inset ring-foreground",
                  )}
                  aria-label={`${DAY_NAMES[day.weekday - 1]} de ${hhmm(segment.from)} a ${hhmm(segment.to)}: ${formatMoney(segment.price)}, ${segmentSource(segment)}`}
                  onClick={() => setSelected({ date: day.date, index })}
                >
                  <span className="truncate">{formatMoney(segment.price)}</span>
                </button>
              ))}
            </div>
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>{hhmm(hours.start)}</span>
              <span>{hhmm(hours.end)}</span>
            </div>
            {chosen ? (
              <p className="text-sm" role="status">
                De {hhmm(chosen.from)} a {hhmm(chosen.to)}:{" "}
                <strong>{formatMoney(chosen.price)}</strong> · {segmentSource(chosen)}
              </p>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
