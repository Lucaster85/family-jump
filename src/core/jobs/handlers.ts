import { and, eq, lt } from "drizzle-orm";
import { z } from "zod";
import { jobs } from "../db/schema";
import { DONE_RETENTION_MS } from "./worker";
import { createEmailProvider } from "../providers/email";
import { brandFromSettings, registerEmailJobHandler } from "../email/handler";
import { getEnv } from "../env";
import { registerJobHandler } from "./registry";

/** Registra los manejadores de las tareas del sistema. Lo llaman el worker y las pruebas. */
export function registerCoreJobHandlers(): void {
  // Borra las tareas terminadas hace más de 14 días. Se puede correr dos veces sin daño.
  registerJobHandler("jobs.cleanup", z.object({}), async (_payload, { db, now }) => {
    const limit = new Date(now.getTime() - DONE_RETENTION_MS);
    await db.delete(jobs).where(and(eq(jobs.status, "done"), lt(jobs.updatedAt, limit)));
  });

  // Envío de emails (P8): el proveedor y la configuración salen de las variables de entorno.
  registerEmailJobHandler({
    provider: () => createEmailProvider(getEnv()),
    config: () => ({ appEnv: getEnv().APP_ENV, testRedirect: getEnv().TEST_EMAIL_REDIRECT }),
    brand: brandFromSettings,
  });
}
