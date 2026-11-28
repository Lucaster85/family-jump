"use server";

import { z } from "zod";
import { audit, auditActorOf } from "@/core/audit";
import { getDb, type Database } from "@/core/db/client";
import { withTransaction } from "@/core/db/transaction";
import { getEnv } from "@/core/env";
import { PERMISSIONS } from "@/core/auth/permissions";
import { RATE_LIMITS } from "@/core/rate-limit";
import { issueApproval, getApprovableAction, loginWithPin } from "@/core/staff-auth";
import { defineAction } from "@/modules/_shared/action";
import { ActionError, MESSAGES } from "@/modules/_shared/errors";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { setStaffCookie } from "../cookies";
import { getCurrentDevice, getSecurityConfig } from "../server";

const id = z.string().length(26);
const pin = z.string().regex(/^\d{4,8}$/, "El PIN son solo números");

/** Mensaje para cada motivo por el que un PIN no sirve. Nunca dice si el PIN estaba bien o mal escrito de más. */
function pinFailure(result: { kind: string; until?: Date }): never {
  if (result.kind === "person_locked")
    throw new ActionError(
      "locked",
      "Tu PIN está bloqueado por varios intentos fallidos. Probá más tarde o pedile a un encargado que lo desbloquee.",
    );
  if (result.kind === "device_locked")
    throw new ActionError(
      "device_locked",
      "Este puesto está bloqueado por varios intentos fallidos. Probá en unos minutos.",
    );
  throw new ActionError("invalid_pin", "El PIN no es correcto.");
}

/**
 * En un puesto enrolado, una persona toca su nombre e ingresa su PIN: queda como operador activo hasta
 * 5 minutos sin uso o hasta que toque "Cambiar de operador". **Fuera de un dispositivo enrolado, el PIN no sirve.**
 */
export const selectOperatorAction = defineAction({
  name: "operator.select",
  access: { kind: "public" },
  input: z.object({ staffMemberId: id, pin }),
  rateLimit: RATE_LIMITS.login,
  handler: async ({ staffMemberId, pin: value }, { clientIp }) => {
    const device = await getCurrentDevice();
    const result = await loginWithPin(
      getDb(),
      getEnv().STAFF_SESSION_SECRET,
      await getSecurityConfig(),
      {
        device,
        staffMemberId,
        pin: value,
        ip: clientIp,
      },
    );
    if (result.kind !== "ok") pinFailure(result);
    await setStaffCookie(result.token);
  },
});

/**
 * Pide la aprobación de una acción (PIN en el momento o autorización en el momento). Quien ingresa su PIN
 * tiene que tener el permiso de la acción, que sale del servidor: el cliente no lo elige. Devuelve una
 * aprobación de un solo uso (2 minutos), atada a esa acción, a esos datos y a este puesto.
 */
export const requestApprovalAction = defineAction({
  name: "operator.requestApproval",
  access: { kind: "session", allowPin: true },
  input: z.object({
    action: z.string().min(1).max(80),
    payload: z.unknown(),
    approverStaffMemberId: id,
    pin,
    kind: z.enum(["confirm", "authorize"]),
  }),
  rateLimit: RATE_LIMITS.login,
  handler: async ({ action, payload, approverStaffMemberId, pin: value, kind }, { session }) => {
    const registered = getApprovableAction(action);
    if (!registered || !session || session.method !== "pin")
      throw new ActionError("not_allowed", MESSAGES.unauthorized);
    const runtime = getActionRuntime();
    const result = await issueApproval(
      getDb(),
      getEnv().STAFF_SESSION_SECRET,
      await getSecurityConfig(),
      {
        device: await getCurrentDevice(),
        kind,
        action,
        payload,
        permission: registered.permission,
        operatorStaffMemberId: session.staffMemberId,
        approverStaffMemberId,
        pin: value,
        authContextFor: (staffMemberId) =>
          runtime.getAuthContext({
            ...session,
            staffMemberId,
            userId: null,
            isSuperadmin: false,
            method: "pin",
          }),
      },
    );
    if (result.kind === "no_permission")
      throw new ActionError("no_permission", "Esa persona no tiene permiso para autorizar esto.");
    if (result.kind !== "ok") pinFailure(result);
    await withTransaction(
      (tx) =>
        audit(tx, {
          actor: auditActorOf({ staffMemberId: session.staffMemberId, userId: null }),
          action: "approval.issued",
          entityType: "action",
          after: { action, kind, permission: PERMISSIONS[registered.permission].name },
          authorizedByStaffMemberId: approverStaffMemberId,
          deviceId: session.deviceId ?? null,
        }),
      { db: getDb() as Database },
    );
    return { token: result.token };
  },
});
