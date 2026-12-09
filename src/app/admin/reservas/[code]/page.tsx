import Link from "next/link";
import { notFound } from "next/navigation";
import { coverageBadge } from "@/core/consents/coverage-text";
import { findBookingByCode, getBookingDetail, whatsappNotice } from "@/core/bookings";
import { businessDate, formatDateTime, localTime, nowUtc } from "@/core/dates";
import {
  BalanceBadge,
  BookingDiscountButton,
  BookingDocuments,
  BookingQr,
  NotesEditor,
  ParticipantsEditor,
} from "@/modules/bookings/components/booking-detail";
import { BookingChangeButtons } from "@/modules/bookings/components/booking-changes";
import { WhatsappNotice } from "@/modules/bookings/components/whatsapp-notice";
import { hasPermission, requirePermission } from "@/modules/_shared/guard";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { Card, CardText, CardTitle, PageHeader, StatusBadge, dayLabel } from "@/ui";

export const metadata = { title: "Reserva" };

/** Detalle de una reserva (plan de la etapa 4, paso RS6). `bookings.view`, de una sede propia. */
export default async function BookingDetailPage({ params }: { params: Promise<{ code: string }> }) {
  await requirePermission("bookings.view");
  const { code } = await params;
  const runtime = getActionRuntime();
  const db = runtime.getDb();
  const session = await runtime.getStaffSession();
  const found = await findBookingByCode(
    db,
    code,
    session?.isSuperadmin ? null : (session?.locationIds ?? []),
  );
  if (!found) notFound();
  const detail = await getBookingDetail(db, found.id);
  if (!detail) notFound();
  const [canEdit, canSeeCustomer, canDiscount, canChange] = await Promise.all([
    hasPermission("bookings.create"),
    hasPermission("customers.view"),
    hasPermission("bookings.discount"),
    hasPermission("bookings.cancel"),
  ]);
  const whatsapp = await whatsappNotice(db, found.id);
  const tz = detail.timeZone;
  const time = localTime(detail.startsAt, tz);
  const editable =
    canEdit && (detail.status === "confirmed" || detail.status === "pending_payment");
  return (
    <>
      <PageHeader
        title={`Reserva ${detail.code}`}
        description={`${dayLabel(businessDate(detail.startsAt, tz))} · ${time}`}
        helpTopic="cargar-una-reserva-en-recepcion"
      />
      <div className="flex flex-col gap-4">
        <Card className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone={detail.status === "confirmed" ? "info" : "neutral"}>
              {detail.statusLabel}
            </StatusBadge>
            <BalanceBadge label={detail.balance.label} state={detail.balance.state} />
          </div>
          {detail.status === "pending_payment" && detail.heldUntil ? (
            <CardText className="text-sm">
              Retenida hasta las {localTime(detail.heldUntil, tz)} esperando el pago.
            </CardText>
          ) : null}
          {detail.cancelReason ? (
            <CardText className="text-sm">Cancelada: {detail.cancelReason}</CardText>
          ) : null}
          {detail.status === "expired" ? (
            <CardText className="text-sm">Se venció el tiempo para pagar.</CardText>
          ) : null}
          <ul className="flex flex-col gap-1">
            {detail.items.map((item) => (
              <li key={item.id}>
                <span className="font-semibold">{item.productName}</span> · {item.zoneName} ·{" "}
                {localTime(item.startsAt, tz)} · {item.persons}{" "}
                {item.persons === 1 ? "persona" : "personas"}
              </li>
            ))}
          </ul>
          {detail.lines.length ? (
            <CardText className="text-sm">
              {detail.lines
                .map((l) => `${l.name}${l.variantName ? ` ${l.variantName}` : ""} ×${l.quantity}`)
                .join(" · ")}
            </CardText>
          ) : null}
          {detail.arrivalMinutes ? (
            <CardText className="text-sm">Llegar {detail.arrivalMinutes} minutos antes.</CardText>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {canDiscount &&
            detail.status === "confirmed" &&
            (detail.payments.length === 0 || detail.balance.state === "to_collect") ? (
              <BookingDiscountButton
                code={detail.code}
                lines={detail.lines.map((line, index) => ({
                  index,
                  name: `${line.name}${line.variantName ? ` ${line.variantName}` : ""}`,
                }))}
              />
            ) : null}
            {whatsapp ? <WhatsappNotice code={detail.code} url={whatsapp.url} /> : null}
            {canChange && (detail.status === "confirmed" || detail.status === "pending_payment") ? (
              <BookingChangeButtons
                code={detail.code}
                today={businessDate(nowUtc(), tz)}
                date={businessDate(detail.startsAt, tz)}
                canReprogram={detail.status === "confirmed"}
              />
            ) : null}
          </div>
        </Card>

        <Card className="flex flex-col gap-2">
          <CardTitle>Responsable</CardTitle>
          {detail.customer ? (
            canSeeCustomer ? (
              <Link
                href={`/admin/clientes/${detail.customer.id}`}
                className="font-medium underline"
              >
                {detail.customer.name}
              </Link>
            ) : (
              <p>{detail.customer.name}</p>
            )
          ) : (
            <p>Sin datos</p>
          )}
          <CardTitle className="mt-2">Quiénes saltan</CardTitle>
          <ul className="flex flex-col gap-1">
            {detail.participants.map((p) => {
              const badge = p.coverage ? coverageBadge(p.coverage, tz) : null;
              return (
                <li key={p.id} className="flex flex-wrap items-center gap-2">
                  {p.firstName} {p.lastName}
                  {badge ? <StatusBadge tone={badge.tone}>{badge.text}</StatusBadge> : null}
                </li>
              );
            })}
          </ul>
          {detail.unnamed ? (
            <p className="text-sm text-muted-foreground">{detail.unnamed} sin nombre</p>
          ) : null}
          <ParticipantsEditor
            code={detail.code}
            customerId={detail.customer?.id ?? null}
            selected={detail.participants.map((p) => p.id)}
            persons={detail.persons}
            editable={editable}
          />
        </Card>

        <BookingDocuments
          documents={detail.documents.map((doc) => ({
            id: doc.id,
            kind: doc.kind,
            number: doc.number,
            dateText: formatDateTime(doc.createdAt, tz),
            reason: doc.reason,
            total: doc.total,
            items: doc.items.map((item) => ({
              id: item.id,
              productName: item.productName,
              variantName: item.variantName,
              quantity: item.quantity,
              total: item.total,
              children: item.children.map((c) => ({
                id: c.id,
                productName: c.productName,
                quantity: c.quantity,
              })),
              discounts: item.discounts.map((d) => ({
                id: d.id,
                label: d.label,
                amount: d.amount,
                reason: d.reason,
              })),
            })),
          }))}
          payments={detail.payments.map((p, index) => ({
            id: `${index}`,
            amount: p.amount,
            dateText: "",
            method: "Pago",
          }))}
        />
        <NotesEditor code={detail.code} notes={detail.notes} editable={editable} />
        <BookingQr code={detail.code} />
      </div>
    </>
  );
}
