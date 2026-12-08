"use server";

import { z } from "zod";
import { audit, auditActorOf } from "@/core/audit";
import { authorize, type AuthorizedActor, type StaffSession } from "@/core/auth/authorize";
import {
  affectedBookings,
  cancelBooking,
  closeForBookings,
  closureSchema,
  closureScopeSchema,
  moveToDate,
  requireBookingForUpdate,
  whatsappNotice,
} from "@/core/bookings";
import { isValidDateOnly } from "@/core/dates";
import type { Database, DbExecutor } from "@/core/db/client";
import { withTransaction } from "@/core/db/transaction";
import { isEmailEnabled } from "@/core/email";
import { reportError } from "@/core/observability/sentry";
import { defineAction } from "@/modules/_shared/action";
import { ActionError } from "@/modules/_shared/errors";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { quoteCart } from "@/modules/catalog/pricing";
import { asAction } from "../errors";

/**
 * Cerrar un día con reservas (plan de la etapa 4, paso RS12). `bookings.capacity`; pasar o cancelar en
 * bloque pide además `bookings.cancel`. Cada reserva va en **su propia transacción**: una que falla no
 * frena a las demás. Repetir el pedido no mueve ni cancela dos veces.
 */

const capacity = {
  kind: "staff",
  permission: "bookings.capacity",
  locationId: (input: { locationId: string }) => input.locationId,
} as const;

const bulk = {
  locationId: z.string().length(26),
  codes: z.array(z.string().trim().min(1).max(10)).min(1).max(200),
};

export const getClosureAffectedAction = defineAction({
  name: "bookings.closing.affected",
  access: capacity,
  input: closureScopeSchema,
  handler: (closure, { db }) => asAction(() => affectedBookings(db, closure)),
});

export const closeDayWithBookingsAction = defineAction({
  name: "bookings.closing.close",
  access: capacity,
  transactional: true,
  invalidatesWebContent: true,
  input: closureSchema,
  handler: (closure, { db, staff }) =>
    asAction(async () => {
      const closed = await closeForBookings(db, closure);
      await audit(db as never, {
        actor: auditActorOf(staff!),
        action: "bookings.day_closed",
        entityType: closed.kind === "exception" ? "calendar_exception" : "slot_block",
        entityId: closed.id,
        locationId: closure.locationId,
        reason: closure.reason,
        after: closure,
      });
    }),
});

export interface BulkResult {
  code: string;
  ok: boolean;
  message: string;
  /** Para avisar a mano cuando el email no sale. */
  whatsappUrl: string | null;
}

async function requireCancelPermission(session: StaffSession | null) {
  await authorize(getActionRuntime().getAuthContext(session), "bookings.cancel");
}

function emailEnabled(): boolean {
  try {
    return isEmailEnabled();
  } catch {
    return false;
  }
}

/** Corre `change` sobre cada reserva en su propia transacción y devuelve qué pasó con cada una. */
async function forEachBooking(
  db: DbExecutor,
  params: { locationId: string; codes: string[] },
  change: (
    tx: DbExecutor,
    booking: Awaited<ReturnType<typeof requireBookingForUpdate>>,
  ) => Promise<string>,
): Promise<BulkResult[]> {
  const results: BulkResult[] = [];
  for (const code of new Set(params.codes)) {
    try {
      const done = await asAction(() =>
        withTransaction(
          async (tx) => {
            const booking = await requireBookingForUpdate(tx, code, [params.locationId]);
            return { id: booking.id, message: await change(tx, booking) };
          },
          { db: db as Database },
        ),
      );
      const notice = await whatsappNotice(db, done.id);
      const emailed = emailEnabled() && notice?.hasEmail;
      results.push({
        code,
        ok: true,
        message: done.message,
        whatsappUrl: emailed ? null : (notice?.url ?? null),
      });
    } catch (error) {
      // Los errores del núcleo llegan como mensajes para la persona; lo demás se registra.
      const known = error instanceof ActionError;
      if (!known) reportError(error, { action: "bookings.closing.bulk" });
      results.push({
        code,
        ok: false,
        message: known ? error.message : "No se pudo. Probá desde la reserva.",
        whatsappUrl: null,
      });
    }
  }
  return results;
}

export const bulkReprogramBookingsAction = defineAction({
  name: "bookings.closing.reprogram",
  access: capacity,
  input: z.object({ ...bulk, date: z.string().refine(isValidDateOnly, "La fecha no es válida") }),
  handler: async ({ locationId, codes, date }, { db, staff, session }) => {
    await requireCancelPermission(session);
    return forEachBooking(db, { locationId, codes }, async (tx, booking) => {
      if (!(await moveToDate(tx, booking, { date, quoteCart }))) return "Ya estaba en ese día.";
      await auditBulk(tx, staff!, booking, "booking.reprogrammed", {
        before: { code: booking.code, startsAt: booking.startsAt.toISOString() },
        after: { date },
      });
      return "Pasada al nuevo día.";
    });
  },
});

export const bulkCancelBookingsAction = defineAction({
  name: "bookings.closing.cancel",
  access: capacity,
  input: z.object({ ...bulk, reason: z.string().trim().min(1, "Falta el motivo").max(120) }),
  handler: async ({ locationId, codes, reason }, { db, staff, session }) => {
    await requireCancelPermission(session);
    return forEachBooking(db, { locationId, codes }, async (tx, booking) => {
      if (booking.status === "cancelled") return "Ya estaba cancelada.";
      await cancelBooking(tx, booking, { reason });
      await auditBulk(tx, staff!, booking, "booking.cancelled", {
        reason,
        before: { code: booking.code, status: booking.status },
        after: { status: "cancelled" },
      });
      return "Cancelada.";
    });
  },
});

async function auditBulk(
  tx: DbExecutor,
  staff: AuthorizedActor,
  booking: { id: string; locationId: string },
  action: "booking.reprogrammed" | "booking.cancelled",
  data: { reason?: string; before: object; after: object },
) {
  await audit(tx as never, {
    actor: auditActorOf(staff),
    action,
    entityType: "booking",
    entityId: booking.id,
    locationId: booking.locationId,
    ...data,
  });
}
