import { createHash } from "node:crypto";

/**
 * Huella de una firma (plan de la etapa 2, sección 4.4): SHA-256 del JSON canónico (claves ordenadas,
 * sin espacios) de lo firmado. Se imprime en el PDF: cualquier cambio posterior la deja de coincidir.
 */
export interface SignatureHashInput {
  documentKind: string;
  versionId: string;
  versionNumber: number;
  versionContentHash: string;
  signer: { firstName: string; lastName: string; documentType: string; documentNumber: string };
  participants: { id: string; firstName: string; lastName: string; birthDate: string | null }[];
  anonymousCount: number;
  bookingId: string | null;
  organizationId: string | null;
  channel: string;
  signedAt: Date;
  signatureImageSha256: string;
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value instanceof Date) return value.toISOString();
  if (value && typeof value === "object") {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort())
      sorted[key] = canonical((value as Record<string, unknown>)[key]);
    return sorted;
  }
  return value;
}

export function sha256Hex(data: string | Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

export function canonicalJson(value: unknown): string {
  return JSON.stringify(canonical(value));
}

export function signatureHash(input: SignatureHashInput): string {
  const participants = [...input.participants].sort((a, b) =>
    a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
  );
  return sha256Hex(canonicalJson({ ...input, participants }));
}
