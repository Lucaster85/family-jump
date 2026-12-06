import { cn } from "./cn";

/** Estados de una franja (etapa 4, A16) con su color. */
export type OccupancyStatus = "free" | "almost_full" | "full" | "blocked" | "outside_hours";

export const OCCUPANCY_LABELS: Record<OccupancyStatus, string> = {
  free: "Libre",
  almost_full: "Casi lleno",
  full: "Completo",
  blocked: "Bloqueado",
  outside_hours: "Fuera de horario",
};

/** Colores con significado: verde, naranja, rojo, gris y gris rayado. */
export const OCCUPANCY_CLASSES: Record<OccupancyStatus, string> = {
  free: "bg-emerald-600",
  almost_full: "bg-orange-500",
  full: "bg-red-600",
  blocked: "bg-slate-400",
  outside_hours:
    "bg-slate-300 bg-[repeating-linear-gradient(45deg,transparent,transparent_4px,rgba(0,0,0,0.15)_4px,rgba(0,0,0,0.15)_8px)]",
};

const STRIPES =
  "bg-[repeating-linear-gradient(45deg,transparent,transparent_4px,rgba(0,0,0,0.2)_4px,rgba(0,0,0,0.2)_8px)]";

/**
 * Barra de ocupación de una franja (ocupado / capacidad) con el color de su estado y el texto "42 de 60";
 * con bloqueo, la parte bloqueada va rayada al final.
 */
export function OccupancyBar({
  occupied,
  capacity,
  blocked = 0,
  status,
  className,
}: {
  occupied: number;
  capacity: number;
  blocked?: number;
  status: OccupancyStatus;
  className?: string;
}) {
  const total = Math.max(capacity, 1);
  const used = Math.min(100, (occupied / total) * 100);
  const blockedPct = Math.min(100 - used, (blocked / total) * 100);
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <div
        role="meter"
        aria-valuemin={0}
        aria-valuemax={capacity}
        aria-valuenow={occupied}
        aria-label={`${occupied} de ${capacity} · ${OCCUPANCY_LABELS[status]}`}
        data-status={status}
        className="relative flex h-3 w-full overflow-hidden rounded-full bg-muted"
      >
        <div className={cn("h-full", OCCUPANCY_CLASSES[status])} style={{ width: `${used}%` }} />
        {blockedPct > 0 ? (
          <div
            className={cn("ml-auto h-full bg-slate-400", STRIPES)}
            style={{ width: `${blockedPct}%` }}
          />
        ) : null}
      </div>
      <p className="flex justify-between text-sm">
        <span className="font-semibold">
          {occupied} de {capacity}
        </span>
        <span className="text-muted-foreground">{OCCUPANCY_LABELS[status]}</span>
      </p>
    </div>
  );
}
