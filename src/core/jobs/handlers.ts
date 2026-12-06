import { and, eq, lt } from "drizzle-orm";
import { z } from "zod";
import { idempotencyKeys, jobs, rateLimitCounters } from "../db/schema";
import { DONE_RETENTION_MS } from "./worker";
import { createEmailProvider } from "../providers/email";
import { brandFromSettings, registerEmailJobHandler } from "../email/handler";
import { getEnv } from "../env";
import { cleanupUnverifiedUsers } from "../auth/cleanup";
import { recordHeartbeat } from "../health";
import { registerImportJobHandlers } from "../imports/service";
import { getStorage } from "../storage";
import { registerConsentJobHandlers, registerNewVersionNotifier } from "../consents/jobs";
import { registerBookingJobHandlers } from "../bookings/jobs";
import { registerJobHandler } from "./registry";

/** Registra los manejadores de las tareas del sistema. Lo llaman el worker y las pruebas. */
export function registerCoreJobHandlers(): void {
  // Borra las tareas terminadas hace más de 14 días. Se puede correr dos veces sin daño.
  registerJobHandler("jobs.cleanup", z.object({}), async (_payload, { db, now }) => {
    const limit = new Date(now.getTime() - DONE_RETENTION_MS);
    await db.delete(jobs).where(and(eq(jobs.status, "done"), lt(jobs.updatedAt, limit)));
  });

  // Borra las claves de idempotencia de más de 7 días (P10). Se puede correr dos veces sin daño.
  registerJobHandler("idempotency_keys.cleanup", z.object({}), async (_payload, { db, now }) => {
    await db
      .delete(idempotencyKeys)
      .where(lt(idempotencyKeys.createdAt, new Date(now.getTime() - 7 * 24 * 3_600_000)));
  });

  // Borra los contadores del límite de pedidos de ventanas de más de un día (P10).
  registerJobHandler("rate_limits.cleanup", z.object({}), async (_payload, { db, now }) => {
    await db
      .delete(rateLimitCounters)
      .where(lt(rateLimitCounters.windowStart, new Date(now.getTime() - 24 * 3_600_000)));
  });

  // Borra las cuentas de clientes sin verificar de más de una hora (P20, seguridad).
  registerJobHandler("users.cleanup_unverified", z.object({}), async (_payload, { db, now }) => {
    await cleanupUnverifiedUsers(db as never, now);
  });

  // Señal de vida del worker (P18): se encola cada minuto; si la cola o el worker se frenan, deja de actualizarse.
  registerJobHandler("system.heartbeat", z.object({}), async (_payload, { db, now }) => {
    await recordHeartbeat(db as never, "worker", now);
  });

  // Envío de emails (P8): el proveedor y la configuración salen de las variables de entorno.
  registerEmailJobHandler({
    provider: () => createEmailProvider(getEnv()),
    config: () => ({ appEnv: getEnv().APP_ENV, testRedirect: getEnv().TEST_EMAIL_REDIRECT }),
    brand: brandFromSettings,
    storage: getStorage,
  });

  // Importaciones (P12): validan y importan en segundo plano. El archivo vive en el espacio privado.
  registerImportJobHandlers({ storage: getStorage });

  // Firmas (etapa 2, C4): el PDF y la copia por email (esta, solo si hay proveedor de email).
  registerConsentJobHandlers({
    storage: getStorage,
    emailEnabled: () => createEmailProvider(getEnv()).enabled,
  });
  registerNewVersionNotifier({ appUrl: () => getEnv().APP_URL });

  // Reservas (etapa 4): franjas y, desde RS4, retenciones y control del aforo.
  registerBookingJobHandlers();
}
