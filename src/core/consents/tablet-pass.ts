import { randomUUID } from "node:crypto";
import { signPayload, verifySigned } from "../staff-auth/crypto";

/**
 * Pase de firma de la tablet (K13): lo arma recepción desde la ficha y habilita UNA firma en ESE
 * puesto, por 15 minutos, para ESE cliente, ESOS chicos y ESA versión del texto. Va firmado con la
 * clave del personal y viaja en una cookie que el navegador no puede leer.
 */

export const SIGNING_PASS_MINUTES = 15;

export interface SigningPass {
  /** Identificador único: es la clave de idempotencia (un pase sirve una sola vez). */
  jti: string;
  customerId: string;
  participantIds: string[];
  versionId: string;
  deviceId: string;
  /** Quien lo inició: queda como autor de la firma. */
  startedBy: string;
  /** Vencimiento (milisegundos). */
  exp: number;
}

export function createSigningPass(
  secret: string,
  data: Omit<SigningPass, "jti" | "exp">,
  now: Date,
): { token: string; pass: SigningPass } {
  const pass: SigningPass = {
    ...data,
    jti: randomUUID(),
    exp: now.getTime() + SIGNING_PASS_MINUTES * 60_000,
  };
  return { token: signPayload({ kind: "signing-pass", ...pass }, secret), pass };
}

/** El pase, si es válido, no venció y es de este puesto. Si no, `null`. */
export function verifySigningPass(
  secret: string,
  token: string | undefined | null,
  deviceId: string | null | undefined,
  now: Date,
): SigningPass | null {
  if (!token || !deviceId) return null;
  const data = verifySigned<SigningPass & { kind?: string }>(token, secret);
  if (!data || data.kind !== "signing-pass") return null;
  if (typeof data.exp !== "number" || data.exp <= now.getTime()) return null;
  if (data.deviceId !== deviceId) return null;
  if (!Array.isArray(data.participantIds) || typeof data.jti !== "string") return null;
  return {
    jti: data.jti,
    customerId: data.customerId,
    participantIds: data.participantIds,
    versionId: data.versionId,
    deviceId: data.deviceId,
    startedBy: data.startedBy,
    exp: data.exp,
  };
}
