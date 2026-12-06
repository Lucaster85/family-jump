import { cn } from "./cn";
import { OCCUPANCY_CLASSES, OCCUPANCY_LABELS, type OccupancyStatus } from "./occupancy-bar";

export interface HeatCell {
  /** "15:00". */
  time: string;
  status: OccupancyStatus;
  /** "42/60". */
  value: string;
}

export interface HeatRow {
  date: string;
  /** "Lunes 01/03". */
  label: string;
  cells: HeatCell[];
}

/**
 * Grilla de días × horas con celdas de color (vista de semana del tablero, etapa 4). En celular, un día
 * por fila con sus horas en una tira que se desliza; tocar un día avisa con `onPickDay`.
 */
export function HeatGrid({
  rows,
  onPickDay,
  label = "Ocupación de la semana",
}: {
  rows: HeatRow[];
  onPickDay?: (date: string) => void;
  label?: string;
}) {
  return (
    <ul aria-label={label} className="flex flex-col gap-3">
      {rows.map((row) => (
        <li key={row.date} className="flex flex-col gap-1">
          <button
            type="button"
            className="min-h-11 self-start text-left font-semibold underline-offset-4 hover:underline"
            onClick={() => onPickDay?.(row.date)}
          >
            {row.label}
          </button>
          {row.cells.length === 0 ? (
            <p className="text-sm text-muted-foreground">Cerrado</p>
          ) : (
            <div className="-mx-1 overflow-x-auto px-1 pb-1">
              <ul className="flex gap-1">
                {row.cells.map((cell) => (
                  <li
                    key={cell.time}
                    title={`${cell.time} · ${cell.value} · ${OCCUPANCY_LABELS[cell.status]}`}
                    data-status={cell.status}
                    className={cn(
                      "flex min-w-14 shrink-0 flex-col items-center rounded-ui px-1 py-1 text-xs font-semibold text-white",
                      OCCUPANCY_CLASSES[cell.status],
                      (cell.status === "outside_hours" || cell.status === "blocked") &&
                        "text-foreground",
                    )}
                  >
                    <span>{cell.time}</span>
                    <span>{cell.value}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
