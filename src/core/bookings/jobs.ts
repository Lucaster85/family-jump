import { z } from "zod";
import type { Database } from "../db/client";
import { registerJobHandler } from "../jobs/registry";
import { getSetting } from "../settings/service";
import { runDailySlotSync, runSlotSync } from "./sync";

/**
 * Tareas del módulo de reservas (plan de la etapa 4). Con el módulo `bookings` apagado no hacen nada
 * (`14`, sección 3: módulo apagado = tareas bloqueadas). Se pueden correr dos veces sin daño.
 */

async function bookingsEnabled(): Promise<boolean> {
  return (await getSetting("platform.modules")).includes("bookings");
}

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export function registerBookingJobHandlers(): void {
  // RS2: regenera las franjas de una sede (hoy a hoy + horizonte, o el rango indicado).
  registerJobHandler(
    "slots.sync",
    z.object({
      locationId: z.string().length(26),
      from: isoDate.optional(),
      to: isoDate.optional(),
    }),
    async ({ locationId, from, to }, { db, now }) => {
      if (!(await bookingsEnabled())) return;
      await runSlotSync(db as Database, locationId, { now, from, to });
    },
  );

  // RS2: la tarea diaria completa el horizonte de cada sede.
  registerJobHandler("slots.sync_daily", z.object({}), async (_payload, { db, now }) => {
    if (!(await bookingsEnabled())) return;
    await runDailySlotSync(db as Database, now);
  });
}
