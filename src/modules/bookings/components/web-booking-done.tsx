"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { formatCountdown } from "@/core/bookings/countdown";
import {
  Button,
  Card,
  CardText,
  CardTitle,
  ConfirmDialog,
  LiveStatus,
  QrCode,
  StatusBadge,
  useLiveQuery,
} from "@/ui";
import {
  cancelWebHoldAction,
  getMyWebBookingAction,
  retryWebPaymentAction,
  simulateFakePaymentAction,
} from "../actions/web-actions";
import type { WebBookingView } from "../web-view";

/** La cuenta regresiva para pagar ("Tenés 14:32 para pagar"). */
function Countdown({ until }: { until: string }) {
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <p className="text-2xl font-bold" aria-live="polite">
      Tenés {formatCountdown(until, now)} para pagar
    </p>
  );
}

/** Lo que el cliente ve de su reserva confirmada: código, QR, día, hora, llegada y consentimientos. */
export function ConfirmedBooking({ view }: { view: WebBookingView }) {
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone="success">Confirmada</StatusBadge>
        <span className="text-sm text-muted-foreground">{view.balanceLabel}</span>
      </div>
      <p className="font-mono text-4xl font-bold tracking-widest" aria-label="Código de la reserva">
        {view.code}
      </p>
      <QrCode value={view.code} label={`Código QR de la reserva ${view.code}`} />
      <p className="text-xl font-semibold">
        {view.dateText} · {view.time}
      </p>
      {view.arrivalMinutes ? (
        <p className="text-base font-medium">Llegá {view.arrivalMinutes} minutos antes.</p>
      ) : null}
      <ul className="text-base">
        {view.lines.map((line) => (
          <li key={line.name}>
            {line.name} ×{line.quantity}
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted-foreground">
        Mostrá el código o el QR en recepción. Las medias se retiran en recepción.
      </p>
      {view.pendingConsent.length ? (
        <div className="flex flex-col gap-2 rounded-ui border border-amber-300 bg-amber-50 p-3">
          <p>
            Falta firmar el consentimiento de <strong>{view.pendingConsent.join(", ")}</strong>.
          </p>
          <Link href="/cuenta/consentimiento" className="font-semibold text-brand underline">
            Firmar ahora
          </Link>
        </div>
      ) : null}
    </Card>
  );
}

/**
 * La pantalla final de la reserva web (RS8): retenida, con la cuenta regresiva, "Pagar" y "Cancelar", y
 * en vivo hasta que queda confirmada; confirmada, el código y el QR; vencida, "Volver a reservar".
 */
export function WebBookingDone({ initial }: { initial: WebBookingView }) {
  const router = useRouter();
  const live = useLiveQuery<WebBookingView>(
    async () => {
      const result = await getMyWebBookingAction({ code: initial.code });
      return result.ok ? result.data : null;
    },
    { initial, key: initial.code, intervalMs: initial.status === "pending_payment" ? 3000 : 30000 },
  );
  const view = live.data ?? initial;
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const [cancelling, setCancelling] = React.useState(false);

  async function pay() {
    if (pending) return;
    setPending(true);
    setError(undefined);
    const result = await retryWebPaymentAction({ code: view.code });
    setPending(false);
    if (!result.ok) return setError(result.message);
    window.location.assign(result.data.checkoutUrl);
  }

  async function release() {
    if (pending) return;
    setPending(true);
    const result = await cancelWebHoldAction({ code: view.code });
    setPending(false);
    setCancelling(false);
    if (!result.ok) return setError(result.message);
    live.refresh();
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-bold">Tu reserva</h1>
      {view.status === "pending_payment" ? (
        <Card className="flex flex-col gap-3">
          <LiveStatus updatedAt={live.updatedAt} offline={live.offline} />
          {view.heldUntil ? <Countdown until={view.heldUntil} /> : null}
          <CardText>
            {view.dateText} · {view.time} · {view.persons}{" "}
            {view.persons === 1 ? "persona" : "personas"}
          </CardText>
          {view.intentStatus === "rejected" ? (
            <p role="alert" className="font-medium text-danger">
              El pago no se aprobó. Podés probar de nuevo.
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button size="large" disabled={pending} onClick={() => void pay()}>
              Pagar
            </Button>
            <Button variant="ghost" onClick={() => setCancelling(true)}>
              Cancelar
            </Button>
          </div>
        </Card>
      ) : null}
      {view.status === "confirmed" ? <ConfirmedBooking view={view} /> : null}
      {view.status === "expired" ? (
        <Card className="flex flex-col gap-3">
          {view.balanceState === "to_refund" ? (
            <CardTitle>Tu pago llegó tarde y el lugar ya no estaba: te lo devolvemos</CardTitle>
          ) : (
            <CardTitle>Se venció el tiempo para pagar</CardTitle>
          )}
          <Link href="/reservar" className="font-semibold text-brand underline">
            Volver a reservar
          </Link>
        </Card>
      ) : null}
      {view.status === "cancelled" ? (
        <Card className="flex flex-col gap-3">
          <CardTitle>La reserva quedó cancelada</CardTitle>
          <Link href="/reservar" className="font-semibold text-brand underline">
            Volver a reservar
          </Link>
        </Card>
      ) : null}
      {error ? (
        <p role="alert" className="text-base font-medium text-danger">
          {error}
        </p>
      ) : null}
      <Link href="/cuenta/reservas" className="font-semibold text-brand underline">
        Ver mis reservas
      </Link>
      <ConfirmDialog
        open={cancelling}
        title="Soltar la reserva"
        message="Los lugares quedan libres para otros."
        confirmLabel="Soltar"
        pending={pending}
        onConfirm={() => void release()}
        onCancel={() => setCancelling(false)}
      />
    </div>
  );
}

/** El checkout del pago simulado: "Aprobar" o "Rechazar" (solo en local y test). */
export function FakeCheckout({
  reference,
  amountText,
  code,
}: {
  reference: string;
  amountText: string;
  code: string;
}) {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string>();
  async function decide(outcome: "approve" | "reject") {
    if (pending) return;
    setPending(true);
    const result = await simulateFakePaymentAction({ reference, outcome });
    setPending(false);
    if (!result.ok) return setError(result.message);
    router.push(`/reservar/listo/${code}`);
  }
  return (
    <Card className="flex flex-col gap-4">
      <CardTitle>Pago simulado</CardTitle>
      <CardText>Este checkout es de prueba: no se cobra nada.</CardText>
      <CardText>
        Reserva <span data-testid="booking-code">{code}</span>
      </CardText>
      <p className="text-3xl font-bold">{amountText}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="large" disabled={pending} onClick={() => void decide("approve")}>
          Aprobar
        </Button>
        <Button variant="outline" disabled={pending} onClick={() => void decide("reject")}>
          Rechazar
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-base font-medium text-danger">
          {error}
        </p>
      ) : null}
    </Card>
  );
}
