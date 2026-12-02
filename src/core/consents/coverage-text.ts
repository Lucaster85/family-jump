import type { Coverage } from "./coverage";

/** Cómo se ve el estado de la firma de una persona (sin base de datos: lo usan las pantallas). */
export interface CoverageBadge {
  text: string;
  tone: "success" | "warning" | "danger";
}

function shortDate(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone,
  }).format(instant);
}

export function coverageBadge(coverage: Coverage, timeZone: string): CoverageBadge | null {
  switch (coverage.status) {
    case "covered":
      return {
        text: coverage.validUntil
          ? `Firmado hasta el ${shortDate(coverage.validUntil, timeZone)}`
          : "Firmado",
        tone: "success",
      };
    case "outdated":
      return { text: "Hay un texto nuevo para firmar", tone: "warning" };
    case "expired":
      return {
        text: coverage.expiredAt
          ? `Se venció el ${shortDate(coverage.expiredAt, timeZone)}`
          : "Se venció",
        tone: "danger",
      };
    case "missing":
      return { text: "Falta firmar", tone: "danger" };
    default:
      return null;
  }
}
