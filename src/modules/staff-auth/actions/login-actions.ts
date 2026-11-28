"use server";

import { z } from "zod";
import { audit, auditActorOf } from "@/core/audit";
import { getDb } from "@/core/db/client";
import { getEnv } from "@/core/env";
import { RATE_LIMITS, rateLimit, rateLimitKey } from "@/core/rate-limit";
import {
  PasswordError,
  beginTwoFactorSetup,
  changePassword,
  confirmTwoFactorSetup,
  createStaffSession,
  endStaffSession,
  hasTwoFactor,
  loadStaffIdentity,
  needsTwoFactor,
  otpauthUri,
  signPayload,
  verifySigned,
  verifyStaffCredentials,
  verifyTwoFactor,
  type StaffIdentity,
} from "@/core/staff-auth";
import { withTransaction } from "@/core/db/transaction";
import { defineAction } from "@/modules/_shared/action";
import { ActionError, MESSAGES } from "@/modules/_shared/errors";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { getSetting } from "@/core/settings";
import {
  PREAUTH_COOKIE,
  PREAUTH_TTL_MS,
  STAFF_COOKIE,
  clearCookie,
  readCookie,
  setPreauthCookie,
  setStaffCookie,
} from "../cookies";
import { getSecurityConfig } from "../server";

/** Siguiente paso del ingreso, según lo que falte. */
export type LoginStep = "change_password" | "two_factor" | "two_factor_setup" | "done";

interface PreauthState {
  userId: string;
  changedPassword: boolean;
  secondFactorOk: boolean;
  exp: number;
}

const secret = () => getEnv().STAFF_SESSION_SECRET;

async function readPreauth(): Promise<PreauthState | null> {
  const raw = await readCookie(PREAUTH_COOKIE);
  const state = raw ? verifySigned<PreauthState>(raw, secret()) : null;
  return state && state.exp > Date.now() ? state : null;
}

async function writePreauth(state: Omit<PreauthState, "exp">): Promise<void> {
  await setPreauthCookie(signPayload({ ...state, exp: Date.now() + PREAUTH_TTL_MS }, secret()));
}

async function nextStep(identity: StaffIdentity, state: PreauthState): Promise<LoginStep> {
  if (identity.mustChangePassword && !state.changedPassword) return "change_password";
  if (needsTwoFactor(identity) && !state.secondFactorOk)
    return (await hasTwoFactor(getDb(), identity.userId)) ? "two_factor" : "two_factor_setup";
  return "done";
}

/** Abre la sesión del personal (con contraseña) y deja la cookie. Los ingresos del superadmin quedan en la auditoría. */
async function finishLogin(identity: StaffIdentity): Promise<void> {
  const db = getDb();
  const runtime = getActionRuntime();
  const { token } = await createStaffSession(db, secret(), await getSecurityConfig(), {
    staffMemberId: identity.staffMemberId,
    userId: identity.userId,
    method: "password",
    ip: await runtime.getClientIp(),
  });
  if (identity.isSuperadmin) {
    await withTransaction(
      (tx) =>
        audit(tx, {
          actor: auditActorOf({ staffMemberId: null, userId: identity.userId }),
          action: "superadmin.login",
          entityType: "user",
          entityId: identity.userId,
        }),
      { db },
    );
  }
  await setStaffCookie(token);
  await clearCookie(PREAUTH_COOKIE);
}

const publicLimit = { limit: 30, windowSeconds: 15 * 60 } as const;

/** Paso 1: email y contraseña. El mensaje de error es siempre el mismo. */
export const staffLoginAction = defineAction({
  name: "staffAuth.login",
  access: { kind: "public" },
  input: z.object({
    email: z.string().trim().min(3).max(190),
    password: z.string().min(1).max(200),
  }),
  rateLimit: publicLimit,
  handler: async ({ email, password }, { clientIp }) => {
    const db = getDb();
    // Límite de intentos de ingreso: 10 cada 15 minutos por IP y por email.
    for (const key of [
      rateLimitKey("staff-login", "ip", clientIp),
      rateLimitKey("staff-login", "email", email),
    ]) {
      if (!(await rateLimit(db, key, RATE_LIMITS.login)).allowed)
        throw new ActionError("rate_limited", MESSAGES.rateLimited);
    }
    const identity = await verifyStaffCredentials(db, email, password);
    if (!identity)
      throw new ActionError("invalid_credentials", "El email o la contraseña no son correctos.");
    const state = {
      userId: identity.userId,
      changedPassword: false,
      secondFactorOk: false,
      exp: 0,
    };
    const step = await nextStep(identity, state);
    if (step === "done") await finishLogin(identity);
    else await writePreauth(state);
    return { step };
  },
});

async function requirePreauth() {
  const state = await readPreauth();
  const identity = state ? await loadStaffIdentity(getDb(), state.userId) : null;
  if (!state || !identity) throw new ActionError("expired", "Pasó mucho tiempo. Volvé a ingresar.");
  return { state, identity };
}

/** Paso 2 (si hace falta): cambiar la contraseña temporal. */
export const changeInitialPasswordAction = defineAction({
  name: "staffAuth.changeInitialPassword",
  access: { kind: "public" },
  input: z.object({ newPassword: z.string().min(1).max(200) }),
  rateLimit: publicLimit,
  handler: async ({ newPassword }) => {
    const { state, identity } = await requirePreauth();
    if (!identity.mustChangePassword)
      throw new ActionError("not_needed", "Esta cuenta no tiene que cambiar la contraseña.");
    try {
      await changePassword(getDb(), {
        userId: identity.userId,
        newPassword,
        security: await getSecurityConfig(),
      });
    } catch (error) {
      if (error instanceof PasswordError) throw new ActionError("invalid_password", error.message);
      throw error;
    }
    const next = { ...state, changedPassword: true };
    const step = await nextStep({ ...identity, mustChangePassword: false }, next);
    if (step === "done") await finishLogin({ ...identity, mustChangePassword: false });
    else await writePreauth(next);
    return { step };
  },
});

/** Paso 3a: empezar a configurar el segundo factor. Devuelve el secreto para cargar en la aplicación. */
export const startTwoFactorSetupAction = defineAction({
  name: "staffAuth.startTwoFactorSetup",
  access: { kind: "public" },
  input: z.object({}),
  rateLimit: publicLimit,
  handler: async () => {
    const { state, identity } = await requirePreauth();
    if (!needsTwoFactor(identity) || (identity.mustChangePassword && !state.changedPassword))
      throw new ActionError("not_allowed", MESSAGES.unauthorized);
    const { secret: totpSecret } = await beginTwoFactorSetup(getDb(), secret(), identity.userId);
    const issuer = (await getSetting("business.identity")).name;
    return {
      secret: totpSecret.match(/.{1,4}/g)!.join(" "),
      uri: otpauthUri(totpSecret, identity.email, issuer),
    };
  },
});

/** Paso 3b: confirmar el segundo factor con un primer código. Entrega los códigos de respaldo UNA vez. */
export const confirmTwoFactorSetupAction = defineAction({
  name: "staffAuth.confirmTwoFactorSetup",
  access: { kind: "public" },
  input: z.object({ code: z.string().trim().min(6).max(8) }),
  rateLimit: publicLimit,
  handler: async ({ code }) => {
    const { identity } = await requirePreauth();
    const confirmed = await confirmTwoFactorSetup(getDb(), secret(), identity.userId, code);
    if (!confirmed)
      throw new ActionError(
        "invalid_code",
        "El código no es correcto. Probá con el que muestra la aplicación ahora.",
      );
    await finishLogin(identity);
    return { backupCodes: confirmed.backupCodes };
  },
});

/** Paso 3 (con el segundo factor ya configurado): ingresar el código de la aplicación o uno de respaldo. */
export const verifyTwoFactorAction = defineAction({
  name: "staffAuth.verifyTwoFactor",
  access: { kind: "public" },
  input: z.object({ code: z.string().trim().min(6).max(12) }),
  rateLimit: publicLimit,
  handler: async ({ code }, { clientIp }) => {
    const db = getDb();
    const { identity } = await requirePreauth();
    if (
      !(await rateLimit(db, rateLimitKey("staff-2fa", "user", identity.userId), RATE_LIMITS.login))
        .allowed
    ) {
      throw new ActionError("rate_limited", MESSAGES.rateLimited);
    }
    if (!(await verifyTwoFactor(db, secret(), identity.userId, code))) {
      throw new ActionError("invalid_code", "El código no es correcto.");
    }
    void clientIp;
    await finishLogin(identity);
    return { step: "done" as const };
  },
});

/** Cerrar sesión (o cambiar de operador en un puesto). */
export const staffLogoutAction = defineAction({
  name: "staffAuth.logout",
  access: { kind: "session", allowPin: true },
  input: z.object({}),
  handler: async () => {
    await endStaffSession(getDb(), secret(), await readCookie(STAFF_COOKIE));
    await clearCookie(STAFF_COOKIE);
  },
});

/** Mi perfil: cambiar mi contraseña (pide la actual). Corta las demás sesiones. */
export const changeMyPasswordAction = defineAction({
  name: "staffAuth.changeMyPassword",
  access: { kind: "session" },
  input: z.object({
    currentPassword: z.string().min(1).max(200),
    newPassword: z.string().min(1).max(200),
  }),
  handler: async ({ currentPassword, newPassword }, { session }) => {
    const db = getDb();
    const identity = session?.userId ? await loadStaffIdentity(db, session.userId) : null;
    if (!identity || !(await verifyStaffCredentials(db, identity.email, currentPassword))) {
      throw new ActionError("invalid_credentials", "La contraseña actual no es correcta.");
    }
    try {
      await changePassword(db, {
        userId: identity.userId,
        newPassword,
        security: await getSecurityConfig(),
      });
    } catch (error) {
      if (error instanceof PasswordError) throw new ActionError("invalid_password", error.message);
      throw error;
    }
    // Se cortaron todas las sesiones, incluida esta: hay que volver a ingresar.
    await clearCookie(STAFF_COOKIE);
  },
});
