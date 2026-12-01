import { sql } from "drizzle-orm";
import type { Database } from "./db/client";
import { withTransaction } from "./db/transaction";
import { nowUtc } from "./dates";

export interface RateLimitRule {
  limit: number;
  windowSeconds: number;
}

export interface RateLimitResult {
  allowed: boolean;
  count: number;
  limit: number;
  retryAfterSeconds: number;
}

/**
 * Límites iniciales (P10). Se identifica por dirección IP y, cuando aplica, por email o persona.
 * - Ingreso: 10 cada 15 minutos, por IP y por email.
 * - Alta de cuenta: 5 por hora, por IP.
 * - Recuperación de contraseña: 3 por hora, por email.
 */
export const RATE_LIMITS = {
  login: { limit: 10, windowSeconds: 15 * 60 },
  signUp: { limit: 5, windowSeconds: 60 * 60 },
  recovery: { limit: 3, windowSeconds: 60 * 60 },
  /** Pedidos de códigos por email (recuperación y reenvío) desde una misma IP: evita usar la app para mandar correo a otros. */
  otpPerIp: { limit: 20, windowSeconds: 60 * 60 },
  /** Reenvío del código de verificación. */
  resendCode: { limit: 5, windowSeconds: 60 * 60 },
  /** Consultas por el formulario público de la web, desde una misma IP. */
  inquiry: { limit: 5, windowSeconds: 60 * 60 },
} as const satisfies Record<string, RateLimitRule>;

/** Las claves se arman con texto normalizado y se acortan para entrar en la columna. */
export function rateLimitKey(scope: string, ...parts: string[]): string {
  return [scope, ...parts.map((part) => part.trim().toLowerCase())].join(":").slice(0, 190);
}

/**
 * Cuenta un pedido y dice si se superó el límite (ventana fija). El contador se incrementa y se lee
 * en una transacción propia, separada de la acción: un pedido rechazado igual cuenta.
 */
export async function rateLimit(
  db: Database,
  key: string,
  rule: RateLimitRule,
  now: Date = nowUtc(),
): Promise<RateLimitResult> {
  const windowMs = rule.windowSeconds * 1000;
  const windowStartMs = Math.floor(now.getTime() / windowMs) * windowMs;
  const windowStart = new Date(windowStartMs);

  const count = await withTransaction(
    async (tx) => {
      await tx.execute(
        sql`INSERT INTO rate_limit_counters (\`key\`, window_start, \`count\`)
            VALUES (${key}, ${windowStart}, 1)
            ON DUPLICATE KEY UPDATE \`count\` = \`count\` + 1`,
      );
      const [rows] = (await tx.execute(
        sql`SELECT \`count\` AS total FROM rate_limit_counters WHERE \`key\` = ${key} AND window_start = ${windowStart}`,
      )) as unknown as [{ total: number }[]];
      return Number(rows[0]?.total ?? 1);
    },
    { db },
  );

  return {
    allowed: count <= rule.limit,
    count,
    limit: rule.limit,
    retryAfterSeconds: Math.max(1, Math.ceil((windowStartMs + windowMs - now.getTime()) / 1000)),
  };
}
