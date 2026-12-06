import { audit, auditActorOf } from "@/core/audit";
import { authorize, type StaffSession } from "@/core/auth/authorize";
import type { DbExecutor } from "@/core/db/client";
import { getActionRuntime } from "@/modules/_shared/runtime";

/**
 * Ayudas de los descuentos manuales (etapa 4, RS7). Viven fuera de los archivos "use server": una función
 * exportada desde ahí sería una acción que el navegador podría llamar.
 */

/** El tope de descuento de quien opera (el mayor entre su rol y sus extras); 0 si no tiene el permiso. */
export async function discountLimit(session: StaffSession | null): Promise<number> {
  try {
    return (
      (await authorize(getActionRuntime().getAuthContext(session), "bookings.discount")).limit ?? 0
    );
  } catch {
    return 0;
  }
}

/** Todo descuento manual queda en la auditoría: quién, quién autorizó, motivo, porcentaje y monto. */
export async function auditDiscounts(
  db: DbExecutor,
  params: {
    staff: { staffMemberId: string | null; userId: string | null } | null;
    approverId: string | null;
    bookingId: string;
    code: string;
    discounts: {
      scope: string;
      kind: string;
      value: string;
      reason: string;
      lineIndex: number | null;
    }[];
    percents: number[];
    amounts: string[];
  },
) {
  for (const [index, discount] of params.discounts.entries())
    await audit(db as never, {
      actor: auditActorOf(params.staff ?? { staffMemberId: null, userId: null }),
      authorizedByStaffMemberId: params.approverId,
      action: "booking.discount",
      entityType: "booking",
      entityId: params.bookingId,
      reason: discount.reason,
      after: {
        code: params.code,
        scope: discount.scope,
        kind: discount.kind,
        value: discount.value,
        lineIndex: discount.lineIndex,
        effectivePercent: params.percents[index] ?? null,
        amount: params.amounts[index] ?? null,
      },
    });
}
