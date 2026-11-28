import { DEFAULT_TIME_ZONE } from "../core/dates";
import { cn } from "./cn";

export interface AuditLineProps {
  createdAt: Date;
  updatedAt: Date;
  /** Nombre de quien creó. Vacío es "el sistema". */
  createdBy?: string | null;
  updatedBy?: string | null;
  timeZone?: string;
  className?: string;
}

function format(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("es-AR", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

/** Texto de auditoría de una ficha: "Creado por … el …; última modificación por … el …". */
export function formatAuditLine({
  createdAt,
  updatedAt,
  createdBy,
  updatedBy,
  timeZone = DEFAULT_TIME_ZONE,
}: AuditLineProps): string {
  const created = `Creado por ${createdBy || "el sistema"} el ${format(createdAt, timeZone)}`;
  const updated = `última modificación por ${updatedBy || "el sistema"} el ${format(updatedAt, timeZone)}`;
  return `${created}; ${updated}`;
}

/** Línea de auditoría que se muestra al pie de cada ficha. */
export function AuditLine({ className, ...props }: AuditLineProps) {
  return <p className={cn("text-sm text-muted-foreground", className)}>{formatAuditLine(props)}</p>;
}
