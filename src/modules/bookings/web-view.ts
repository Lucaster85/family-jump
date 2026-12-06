import { coverageBadge } from "@/core/consents/coverage-text";
import { needsSignature } from "@/core/consents/coverage";
import { getBookingDetail, latestIntentOf } from "@/core/bookings";
import type { DbExecutor } from "@/core/db/client";
import { businessDate, localTime } from "@/core/dates";
import { isModuleEnabled } from "@/core/modules";
import { formatMoney } from "@/core/money";
import type { bookings } from "@/core/db/schema";
import { dayLabel } from "@/ui/day-label";

/**
 * Lo que ve el cliente de una reserva propia (pantalla final de la reserva web y "Mis reservas"): nunca
 * notas internas ni datos de otros. Se arma siempre desde la reserva del cliente de la sesión.
 */
export async function webBookingView(
  db: DbExecutor,
  booking: typeof bookings.$inferSelect,
  customerId: string,
) {
  const detail = await getBookingDetail(db, booking.id);
  if (!detail || detail.customer?.id !== customerId) throw new Error("No es de este cliente");
  const tz = detail.timeZone;
  const intent = await latestIntentOf(db, booking.id);
  const consentsOn = await isModuleEnabled("consents");
  const pendingConsent = consentsOn
    ? detail.participants
        .filter((p) => p.coverage && needsSignature(p.coverage))
        .map((p) => `${p.firstName} ${p.lastName}`)
    : [];
  const totalOfLines = detail.lines.reduce((sum, line) => sum + Number(line.total), 0);
  return {
    code: detail.code,
    status: detail.status,
    statusLabel: detail.statusLabel,
    heldUntil: detail.heldUntil ? detail.heldUntil.toISOString() : null,
    intentStatus: intent?.status ?? null,
    dateText: dayLabel(businessDate(detail.startsAt, tz)),
    time: localTime(detail.startsAt, tz),
    startsAt: detail.startsAt.toISOString(),
    arrivalMinutes: detail.arrivalMinutes,
    persons: detail.persons,
    lines: detail.lines.map((line) => ({
      name: `${line.name}${line.variantName ? ` ${line.variantName}` : ""}`,
      quantity: line.quantity,
    })),
    extras: detail.lines.filter(
      (line) => !detail.items.some((item) => item.productName === line.name),
    ),
    totalText: formatMoney(totalOfLines.toFixed(2)),
    balanceLabel: detail.balance.label,
    balanceState: detail.balance.state,
    participants: detail.participants.map((p) => ({
      id: p.id,
      name: `${p.firstName} ${p.lastName}`,
      consent: p.coverage && consentsOn ? coverageBadge(p.coverage, tz) : null,
    })),
    pendingConsent,
    reprogramCount: detail.customerReprogramCount,
  };
}

export type WebBookingView = Awaited<ReturnType<typeof webBookingView>>;
