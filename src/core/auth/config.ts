import { eq } from "drizzle-orm";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { emailOTP } from "better-auth/plugins";
import { clientIpFrom } from "../client-ip";
import type { Database } from "../db/client";
import { accounts, sessions, users, verifications } from "../db/schema";
import type { Env } from "../env";
import { newId } from "../ids";
import { RATE_LIMITS, rateLimitKey, type RateLimitRule } from "../rate-limit";

/** Longitud mínima de la contraseña de un cliente (la configuración de seguridad llega en P17). */
export const CUSTOMER_PASSWORD_MIN_LENGTH = 10;
/** El código de verificación vale 10 minutos y se puede intentar 5 veces. */
export const OTP_EXPIRES_SECONDS = 600;
export const OTP_ALLOWED_ATTEMPTS = 5;

export type OtpType = "sign-in" | "email-verification" | "forget-password" | "change-email";

export interface AuthDeps {
  db: Database;
  env: Pick<Env, "APP_ENV" | "APP_URL" | "BETTER_AUTH_SECRET" | "EMAIL_PROVIDER"> & {
    GOOGLE_CLIENT_ID?: string;
    GOOGLE_CLIENT_SECRET?: string;
  };
  /** Envía el código al email. En producción se apoya en `sendEmail`; las pruebas lo reemplazan. */
  sendOtp: (data: { email: string; otp: string; type: OtpType }) => Promise<void>;
  /** Cuenta un pedido y dice si está permitido (límite de pedidos, P10). Sin esto no hay límite. */
  limiter?: (key: string, rule: RateLimitRule) => Promise<boolean>;
  /** Solo para las pruebas: reemplaza el proveedor de Google por uno simulado. */
  googleOverride?: Record<string, unknown>;
}

/**
 * ¿Se ofrece crear cuenta con email y recuperar la contraseña? Sin servicio de email, en
 * producción **no** (D14): solo queda Google. Fuera de producción funciona, leyendo el código
 * del registro del servidor.
 */
export function emailAuthAvailable(env: Pick<Env, "APP_ENV" | "EMAIL_PROVIDER">): boolean {
  return env.EMAIL_PROVIDER !== "none" || env.APP_ENV !== "production";
}

/** Rutas de la librería que no se ofrecen nunca (sin uso, solo aumentan la superficie de ataque). */
const ALWAYS_BLOCKED = new Set([
  "/sign-in/email-otp",
  "/forget-password/email-otp",
  "/email-otp/check-verification-otp",
  "/email-otp/request-email-change",
  "/email-otp/change-email",
]);

/** Rutas que dependen de un email: se apagan cuando no hay forma de enviarlo. */
const NEEDS_EMAIL = new Set([
  "/sign-up/email",
  "/sign-in/email",
  "/request-password-reset",
  "/reset-password",
  "/send-verification-email",
  "/email-otp/send-verification-otp",
  "/email-otp/verify-email",
  "/email-otp/request-password-reset",
  "/email-otp/reset-password",
]);

export function createAuth({ db, env, sendOtp, limiter, googleOverride }: AuthDeps) {
  const emailEnabled = emailAuthAvailable(env);
  const googleConfigured = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

  return betterAuth({
    appName: "Family Jump",
    baseURL: env.APP_URL,
    secret: env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db, {
      provider: "mysql",
      schema: {
        user: users,
        session: sessions,
        account: accounts,
        verification: verifications,
      },
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: CUSTOMER_PASSWORD_MIN_LENGTH,
      maxPasswordLength: 128,
      // Hasta verificar el email, la cuenta no accede a nada.
      requireEmailVerification: true,
      autoSignIn: false,
    },
    emailVerification: { autoSignInAfterVerification: true },
    socialProviders:
      googleConfigured || googleOverride
        ? {
            google: {
              clientId: env.GOOGLE_CLIENT_ID ?? "sin-configurar",
              clientSecret: env.GOOGLE_CLIENT_SECRET ?? "sin-configurar",
              ...googleOverride,
            },
          }
        : {},
    account: {
      // Si entran con Google y ya hay una cuenta con ese email verificado, es la misma cuenta.
      accountLinking: { enabled: true, trustedProviders: ["google"] },
    },
    user: {
      additionalFields: {
        // `input: false`: no se pueden fijar desde ningún formulario ni pedido.
        isSuperadmin: { type: "boolean", required: false, defaultValue: false, input: false },
        status: { type: "string", required: false, defaultValue: "active", input: false },
      },
    },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: OTP_EXPIRES_SECONDS,
        allowedAttempts: OTP_ALLOWED_ATTEMPTS,
        storeOTP: "hashed",
        sendVerificationOnSignUp: true,
        overrideDefaultEmailVerification: true,
        disableSignUp: true,
        sendVerificationOTP: async (data) => {
          await sendOtp({ email: data.email, otp: data.otp, type: data.type });
        },
      }),
    ],
    // El límite de pedidos es el de la app (`limiter`, P10), no el de la librería.
    rateLimit: { enabled: false },
    advanced: {
      database: { generateId: () => newId() },
      useSecureCookies: env.APP_ENV !== "local",
      cookiePrefix: "fj",
    },
    databaseHooks: {
      session: {
        create: {
          // Una cuenta deshabilitada no puede abrir sesión.
          before: async (session) => {
            const [user] = await db
              .select({ status: users.status })
              .from(users)
              .where(eq(users.id, session.userId))
              .limit(1);
            if (!user || user.status !== "active") {
              throw new APIError("FORBIDDEN", { message: "La cuenta está deshabilitada." });
            }
          },
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ALWAYS_BLOCKED.has(ctx.path) || (!emailEnabled && NEEDS_EMAIL.has(ctx.path))) {
          throw new APIError("NOT_FOUND", { message: "No disponible." });
        }

        // Límite de pedidos: ingreso 10 cada 15 min (IP y email), alta 5 por hora (IP),
        // recuperación 3 por hora (email), reenvío de código 5 por hora (email).
        if (limiter) {
          const ip = clientIpFrom(ctx.request?.headers);
          const body = (ctx.body ?? {}) as { email?: unknown };
          const email = typeof body.email === "string" ? body.email : "";
          const checks: [string, RateLimitRule][] = [];
          if (ctx.path === "/sign-in/email") {
            checks.push([rateLimitKey("login", "ip", ip), RATE_LIMITS.login]);
            if (email) checks.push([rateLimitKey("login", "email", email), RATE_LIMITS.login]);
          } else if (ctx.path === "/sign-up/email") {
            checks.push([rateLimitKey("signup", "ip", ip), RATE_LIMITS.signUp]);
          } else if (ctx.path === "/email-otp/request-password-reset") {
            checks.push([rateLimitKey("otp", "ip", ip), RATE_LIMITS.otpPerIp]);
            if (email)
              checks.push([rateLimitKey("recovery", "email", email), RATE_LIMITS.recovery]);
          } else if (ctx.path === "/email-otp/send-verification-otp") {
            checks.push([rateLimitKey("otp", "ip", ip), RATE_LIMITS.otpPerIp]);
            if (email)
              checks.push([rateLimitKey("resend-code", "email", email), RATE_LIMITS.resendCode]);
          }
          for (const [key, rule] of checks) {
            if (!(await limiter(key, rule))) {
              throw new APIError("TOO_MANY_REQUESTS", {
                message: "Demasiados intentos. Esperá un rato y volvé a probar.",
              });
            }
          }
        }
      }),
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
