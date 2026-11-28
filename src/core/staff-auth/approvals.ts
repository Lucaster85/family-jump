import { and, eq, isNull } from "drizzle-orm";
import type { Database } from "../db/client";
import { actionApprovals } from "../db/schema";
import { nowUtc } from "../dates";
import { newId } from "../ids";
import type { PermissionKey } from "../auth/permissions";
import { authorize, type AuthContext } from "../auth/authorize";
import { hashToken, randomToken, sha256 } from "./crypto";
import type { DeviceRow } from "./devices";
import type { SecurityConfig } from "./sessions";
import { verifyPinAtDevice } from "./pin-login";

/** Una aprobación vale 2 minutos y se usa UNA sola vez. */
export const APPROVAL_TTL_MS = 2 * 60_000;

/** Forma canónica de los datos de una acción (claves ordenadas): la aprobación queda atada a ESOS datos. */
export function payloadHash(payload: unknown): string {
  const canonical = (value: unknown): unknown =>
    Array.isArray(value)
      ? value.map(canonical)
      : value && typeof value === "object"
        ? Object.fromEntries(
            Object.entries(value as Record<string, unknown>)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([k, v]) => [k, canonical(v)]),
          )
        : value;
  return sha256(JSON.stringify(canonical(payload)));
}

export type IssueResult =
  | { kind: "ok"; token: string }
  | { kind: "invalid" }
  | { kind: "person_locked"; until: Date }
  | { kind: "device_locked"; until: Date }
  | { kind: "no_permission" };

/**
 * Emite una aprobación de un solo uso. Quien ingresa su PIN (`approverStaffMemberId`) queda como
 * autor (`confirm`) o como quien autorizó (`authorize`, otra persona distinta del operador); en los
 * dos casos TIENE que tener el permiso. Los PIN fallidos cuentan para el bloqueo de esa persona.
 */
export async function issueApproval(
  db: Database,
  instanceSecret: string,
  security: SecurityConfig,
  params: {
    device: DeviceRow | null;
    kind: "confirm" | "authorize";
    action: string;
    payload: unknown;
    permission: PermissionKey;
    operatorStaffMemberId: string | null;
    approverStaffMemberId: string;
    pin: string;
    authContextFor: (staffMemberId: string) => AuthContext;
  },
  now: Date = nowUtc(),
): Promise<IssueResult> {
  const verified = await verifyPinAtDevice(
    db,
    security,
    { device: params.device, staffMemberId: params.approverStaffMemberId, pin: params.pin },
    now,
  );
  if (verified.kind !== "ok") return verified;

  // El aprobador tiene que tener el permiso de la acción. Un aprobador con PIN no puede usar permisos que no admiten PIN.
  try {
    await authorize(params.authContextFor(params.approverStaffMemberId), params.permission);
  } catch {
    return { kind: "no_permission" };
  }
  if (params.kind === "authorize" && params.approverStaffMemberId === params.operatorStaffMemberId)
    return { kind: "no_permission" };

  const token = randomToken();
  await db.insert(actionApprovals).values({
    id: newId(),
    tokenHash: hashToken(token, instanceSecret),
    action: params.action,
    payloadHash: payloadHash(params.payload),
    kind: params.kind,
    operatorStaffMemberId: params.operatorStaffMemberId,
    approverStaffMemberId: params.approverStaffMemberId,
    deviceId: params.device?.id ?? null,
    expiresAt: new Date(now.getTime() + APPROVAL_TTL_MS),
    createdAt: now,
  });
  return { kind: "ok", token };
}

export type ConsumeResult =
  | {
      kind: "ok";
      approverStaffMemberId: string;
      operatorStaffMemberId: string | null;
      approvalKind: "confirm" | "authorize";
    }
  | { kind: "invalid" };

/**
 * Consume una aprobación: tiene que existir, no estar usada ni vencida, y corresponder a ESA acción,
 * a ESOS datos y a ESE puesto. Se marca usada en el mismo paso (dos usos a la vez: solo pasa uno).
 */
export async function consumeApproval(
  db: Database,
  instanceSecret: string,
  params: {
    token: string | undefined | null;
    action: string;
    payload: unknown;
    deviceId: string | null;
  },
  now: Date = nowUtc(),
): Promise<ConsumeResult> {
  if (!params.token) return { kind: "invalid" };
  const hash = hashToken(params.token, instanceSecret);
  const [approval] = await db
    .select()
    .from(actionApprovals)
    .where(eq(actionApprovals.tokenHash, hash))
    .limit(1);
  if (
    !approval ||
    approval.usedAt ||
    approval.expiresAt.getTime() <= now.getTime() ||
    approval.action !== params.action ||
    approval.payloadHash !== payloadHash(params.payload) ||
    (approval.deviceId ?? null) !== (params.deviceId ?? null)
  ) {
    return { kind: "invalid" };
  }
  const [update] = await db
    .update(actionApprovals)
    .set({ usedAt: now })
    .where(and(eq(actionApprovals.id, approval.id), isNull(actionApprovals.usedAt)));
  if ((update as unknown as { affectedRows: number }).affectedRows !== 1)
    return { kind: "invalid" };
  return {
    kind: "ok",
    approverStaffMemberId: approval.approverStaffMemberId,
    operatorStaffMemberId: approval.operatorStaffMemberId,
    approvalKind: approval.kind === "authorize" ? "authorize" : "confirm",
  };
}
