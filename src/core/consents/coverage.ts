/**
 * Regla de cobertura (plan de la etapa 2, sección 4.3). Función pura: recibe las versiones publicadas
 * de un documento y las firmas de UN participante para ese documento, y dice si está cubierto.
 */

export type CoverageStatus = "not_required" | "covered" | "outdated" | "expired" | "missing";

export interface CoverageVersion {
  versionNumber: number;
  requiresResign: boolean;
}

export interface CoverageSignature {
  versionNumber: number;
  signedAt: Date;
  /** `null` = no vence. */
  expiresAt: Date | null;
  /** Si la firma vale solo para una reserva. */
  bookingId: string | null;
}

export interface Coverage {
  status: CoverageStatus;
  /** Hasta cuándo vale (solo `covered`; `null` = no vence). */
  validUntil?: Date | null;
  /** Cuándo venció (solo `expired`). */
  expiredAt?: Date;
}

/** La versión mínima aceptable: la última publicada que exige volver a firmar. */
export function minimumVersion(versions: readonly CoverageVersion[]): number | null {
  const required = versions.filter((v) => v.requiresResign).map((v) => v.versionNumber);
  if (required.length > 0) return Math.max(...required);
  // Sin ninguna que lo exija (no debería pasar: la primera siempre lo exige), vale la más vieja.
  return versions.length > 0 ? Math.min(...versions.map((v) => v.versionNumber)) : null;
}

export function coverageOf(params: {
  versions: readonly CoverageVersion[];
  signatures: readonly CoverageSignature[];
  now: Date;
  /** La reserva por la que se pregunta; sin ella, solo cuentan las firmas que no son de una reserva. */
  bookingId?: string | null;
}): Coverage {
  const minimum = minimumVersion(params.versions);
  if (minimum === null) return { status: "not_required" };
  const relevant = params.signatures.filter(
    (signature) =>
      signature.bookingId === null || signature.bookingId === (params.bookingId ?? null),
  );
  if (relevant.length === 0) return { status: "missing" };

  const current = relevant.filter((signature) => signature.versionNumber >= minimum);
  const alive = current.filter(
    (signature) => !signature.expiresAt || signature.expiresAt.getTime() > params.now.getTime(),
  );
  if (alive.length > 0) {
    const forever = alive.some((signature) => signature.expiresAt === null);
    const validUntil = forever
      ? null
      : new Date(Math.max(...alive.map((signature) => signature.expiresAt!.getTime())));
    return { status: "covered", validUntil };
  }
  if (current.length > 0) {
    const expiredAt = new Date(
      Math.max(...current.map((signature) => signature.expiresAt!.getTime())),
    );
    return { status: "expired", expiredAt };
  }
  return { status: "outdated" };
}

/** ¿Hace falta pedirle la firma? */
export function needsSignature(coverage: Coverage): boolean {
  return (
    coverage.status === "missing" || coverage.status === "outdated" || coverage.status === "expired"
  );
}
