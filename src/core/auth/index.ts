import { getDb } from "../db/client";
import { sendEmail } from "../email";
import { getEnv } from "../env";
import { createAuth, type Auth, type OtpType } from "./config";

export { emailAuthAvailable, createAuth, type Auth } from "./config";
export { ensureSuperadmin, type EnsureSuperadminResult } from "./superadmin";

/** Envía el código a su destino real: la plantilla correspondiente, por la cola de tareas. */
export async function sendOtpByEmail(
  db: Parameters<typeof sendEmail>[0],
  data: { email: string; otp: string; type: OtpType },
) {
  if (data.type === "email-verification") {
    await sendEmail(db, "verification-code", data.email, { code: data.otp });
  } else if (data.type === "forget-password") {
    await sendEmail(db, "password-reset", data.email, { code: data.otp });
  }
  // `sign-in` y `change-email` no se ofrecen (sus rutas están bloqueadas).
}

const globalForAuth = globalThis as unknown as { __familyJumpAuth?: Auth };

/** La instancia de autenticación de este proceso (se crea la primera vez que se pide). */
export function getAuth(): Auth {
  globalForAuth.__familyJumpAuth ??= createAuth({
    db: getDb(),
    env: getEnv(),
    sendOtp: (data) => sendOtpByEmail(getDb(), data),
  });
  return globalForAuth.__familyJumpAuth;
}
