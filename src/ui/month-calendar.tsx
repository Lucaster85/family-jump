"use client";

import { cn } from "./cn";
import { ChevronLeft, ChevronRight } from "./icons";
import { Button } from "./primitives/button";

export type CalendarDayStatus =
  "free" | "almost_full" | "full" | "closed" | "blocked" | "outside_hours";

const MONTHS = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];
const WEEKDAYS = ["L", "M", "X", "J", "V", "S", "D"];

const STATUS_CLASS: Record<CalendarDayStatus, string> = {
  free: "border-emerald-600 bg-emerald-50 text-emerald-900",
  almost_full: "border-orange-500 bg-orange-50 text-orange-900",
  full: "border-red-300 bg-red-50 text-red-900 line-through",
  closed: "border-border bg-muted text-muted-foreground",
  blocked: "border-border bg-muted text-muted-foreground",
  outside_hours: "border-border bg-muted text-muted-foreground",
};
const STATUS_TEXT: Record<CalendarDayStatus, string> = {
  free: "hay lugar",
  almost_full: "quedan pocos lugares",
  full: "completo",
  closed: "cerrado",
  blocked: "cerrado",
  outside_hours: "cerrado",
};

function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

/**
 * Calendario de un mes con el estado de cada día (color) y los días que no se pueden elegir; un mes por
 * vez (etapa 4, 4.7).
 */
export function MonthCalendar({
  month,
  days,
  value,
  onChange,
  onMonthChange,
  minMonth,
  maxMonth,
}: {
  /** "AAAA-MM". */
  month: string;
  days: { date: string; status: CalendarDayStatus }[];
  value: string | null;
  onChange: (date: string) => void;
  onMonthChange: (month: string) => void;
  minMonth?: string;
  maxMonth?: string;
}) {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const offset = (first.getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const byDate = new Map(days.map((d) => [d.date, d.status]));
  const cells: (string | null)[] = [
    ...Array.from({ length: offset }, () => null),
    ...Array.from({ length }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`),
  ];
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <Button
          variant="outline"
          aria-label="Mes anterior"
          disabled={Boolean(minMonth && month <= minMonth)}
          onClick={() => onMonthChange(shiftMonth(month, -1))}
        >
          <ChevronLeft className="size-5" aria-hidden />
        </Button>
        <p className="text-lg font-semibold" aria-live="polite">
          {MONTHS[m - 1]} {y}
        </p>
        <Button
          variant="outline"
          aria-label="Mes siguiente"
          disabled={Boolean(maxMonth && month >= maxMonth)}
          onClick={() => onMonthChange(shiftMonth(month, 1))}
        >
          <ChevronRight className="size-5" aria-hidden />
        </Button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-sm font-semibold text-muted-foreground">
        {WEEKDAYS.map((day) => (
          <span key={day} aria-hidden>
            {day}
          </span>
        ))}
      </div>
      <ul className="grid grid-cols-7 gap-1" aria-label={`Días de ${MONTHS[m - 1]}`}>
        {cells.map((date, index) => {
          if (!date) return <li key={`empty-${index}`} aria-hidden />;
          const status = byDate.get(date) ?? "closed";
          const selectable = status === "free" || status === "almost_full";
          const day = Number(date.slice(8));
          return (
            <li key={date}>
              <button
                type="button"
                disabled={!selectable}
                aria-pressed={value === date}
                aria-label={`${day} de ${MONTHS[m - 1].toLowerCase()}: ${STATUS_TEXT[status]}`}
                onClick={() => onChange(date)}
                className={cn(
                  "flex aspect-square min-h-11 w-full items-center justify-center rounded-ui border-2 text-base font-semibold",
                  STATUS_CLASS[status],
                  value === date && "ring-2 ring-brand ring-offset-1",
                  !selectable && "cursor-not-allowed",
                )}
              >
                {day}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
