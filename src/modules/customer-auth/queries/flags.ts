import { connection } from "next/server";
import { CUSTOMER_PASSWORD_MIN_LENGTH, emailAuthAvailable } from "@/core/auth/config";
import { getEnv } from "@/core/env";

/** Qué caminos de ingreso se ofrecen en esta instalación. */
export async function getAuthFlags() {
  await connection();
  const env = getEnv();
  return {
    emailAvailable: emailAuthAvailable(env),
    googleAvailable: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
    minPasswordLength: CUSTOMER_PASSWORD_MIN_LENGTH,
  };
}
