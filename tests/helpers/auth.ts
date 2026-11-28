import { createAuth, type Auth } from "../../src/core/auth/config";
import type { Database } from "../../src/core/db/client";
import { rateLimit } from "../../src/core/rate-limit";

export interface TestEnv {
  APP_ENV: "local" | "test" | "production";
  APP_URL: string;
  BETTER_AUTH_SECRET: string;
  EMAIL_PROVIDER: "none" | "resend";
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
}

// Se usa "local" para que el límite de pedidos propio de la librería no frene a las pruebas.
export const TEST_ENV: TestEnv = {
  APP_ENV: "local",
  APP_URL: "http://localhost:3000",
  BETTER_AUTH_SECRET: "una-clave-de-prueba-de-al-menos-32-caracteres!",
  EMAIL_PROVIDER: "none",
};

export interface CapturedOtp {
  email: string;
  otp: string;
  type: string;
}

/** Una instancia de autenticación para pruebas: los códigos se capturan en vez de enviarse. */
export function createTestAuth(
  db: Database,
  options: {
    env?: Partial<TestEnv>;
    googleOverride?: Record<string, unknown>;
    /** Activa el límite de pedidos de la app (P10) contra la base de pruebas. */
    rateLimited?: boolean;
  } = {},
): { auth: Auth; otps: CapturedOtp[]; lastOtp: (email: string, type?: string) => string } {
  const otps: CapturedOtp[] = [];
  const auth = createAuth({
    db,
    env: { ...TEST_ENV, ...options.env },
    sendOtp: async (data) => {
      otps.push(data);
    },
    googleOverride: options.googleOverride,
    limiter: options.rateLimited
      ? async (key, rule) => (await rateLimit(db, key, rule)).allowed
      : undefined,
  });
  return {
    auth,
    otps,
    lastOtp: (email, type = "email-verification") => {
      const found = [...otps].reverse().find((o) => o.email === email && o.type === type);
      if (!found) throw new Error(`No se envió ningún código (${type}) a ${email}`);
      return found.otp;
    },
  };
}

/** Pide una ruta de la librería por HTTP, como lo haría el navegador. */
export function authRequest(auth: Auth, path: string, body: unknown, init: RequestInit = {}) {
  return auth.handler(
    new Request(`http://localhost:3000/api/auth${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
        ...(init.headers ?? {}),
      },
      body: JSON.stringify(body),
    }),
  );
}
