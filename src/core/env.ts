import { z } from "zod";

/**
 * Variables de entorno de la instancia. Es el ÚNICO lugar que lee `process.env`
 * (lo controla una regla de lint). Ninguna se fija al construir la imagen.
 *
 * En P1 solo son obligatorias las que ya se usan; el resto se declara opcional y se
 * vuelve obligatoria en el paso que la necesita (ver docs/etapas/etapa-0-base.md, sección 7).
 */
const optionalText = z
  .string()
  .optional()
  .transform((value) => (value === "" ? undefined : value));

const envSchema = z
  .object({
    APP_ENV: z.enum(["local", "test", "production"]),
    APP_URL: z.url(),
    DATABASE_URL: z.string().min(1),
    MIGRATION_DATABASE_URL: z.string().min(1),
    BETTER_AUTH_SECRET: z.string().min(32, "tiene que tener al menos 32 caracteres"),
    STAFF_SESSION_SECRET: z.string().min(32, "tiene que tener al menos 32 caracteres"),
    SUPERADMIN_EMAIL: optionalText,
    SUPERADMIN_PASSWORD: optionalText,
    GOOGLE_CLIENT_ID: optionalText,
    GOOGLE_CLIENT_SECRET: optionalText,
    EMAIL_PROVIDER: z.enum(["none", "resend"]).default("none"),
    RESEND_API_KEY: optionalText,
    EMAIL_FROM: optionalText,
    R2_ENDPOINT: optionalText,
    R2_ACCESS_KEY_ID: optionalText,
    R2_SECRET_ACCESS_KEY: optionalText,
    R2_PUBLIC_BUCKET: optionalText,
    R2_PUBLIC_BASE_URL: optionalText,
    R2_PRIVATE_BUCKET: optionalText,
    SENTRY_DSN: optionalText,
    TURNSTILE_SECRET_KEY: optionalText,
    /** Pago de la reserva web (etapa 4): `none` (no se ofrece) o `fake` (simulado, solo local y test). */
    PAYMENT_PROVIDER: z.enum(["none", "fake"]).default("none"),
    TEST_ACCESS_USER: optionalText,
    TEST_ACCESS_PASSWORD: optionalText,
    TEST_EMAIL_REDIRECT: optionalText,
  })
  .superRefine((env, ctx) => {
    // El pago simulado nunca en producción: la app no arranca (plan de la etapa 4, sección 4.6).
    if (env.PAYMENT_PROVIDER === "fake" && env.APP_ENV === "production") {
      ctx.addIssue({
        code: "custom",
        path: ["PAYMENT_PROVIDER"],
        message: "fake (pago simulado) solo se permite con APP_ENV=local o test",
      });
    }
    if (Boolean(env.GOOGLE_CLIENT_ID) !== Boolean(env.GOOGLE_CLIENT_SECRET)) {
      ctx.addIssue({
        code: "custom",
        path: ["GOOGLE_CLIENT_SECRET"],
        message: "GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET se definen juntas o ninguna",
      });
    }
    if (env.EMAIL_PROVIDER === "resend") {
      for (const key of ["RESEND_API_KEY", "EMAIL_FROM"] as const) {
        if (!env[key]) {
          ctx.addIssue({
            code: "custom",
            path: [key],
            message: "es obligatoria cuando EMAIL_PROVIDER=resend",
          });
        }
      }
    }
  });

export type Env = z.infer<typeof envSchema>;

export class EnvError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EnvError";
  }
}

/** Valida un conjunto de variables. Corta con un mensaje claro que lista todo lo que falta. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const lines = result.error.issues.map(
      (issue) => `  - ${issue.path.join(".") || "(general)"}: ${issue.message}`,
    );
    throw new EnvError(
      `Faltan variables de entorno o tienen un valor inválido:\n${lines.join("\n")}\n` +
        "Revisá .env.example y tu archivo .env.",
    );
  }
  return result.data;
}

let cached: Env | undefined;

/** Variables validadas de este proceso. Se valida la primera vez que se piden. */
export function getEnv(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}
