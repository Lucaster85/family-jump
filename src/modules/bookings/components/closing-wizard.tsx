"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import {
  Button,
  Card,
  CardList,
  CardText,
  CardTitle,
  ConfirmDialog,
  DateField,
  Select,
  StatusBadge,
  TextField,
  TimeRangeField,
} from "@/ui";
import {
  bulkCancelBookingsAction,
  bulkReprogramBookingsAction,
  closeDayWithBookingsAction,
  getClosureAffectedAction,
  type BulkResult,
} from "../actions/closing-actions";
import { WhatsappNotice } from "./whatsapp-notice";

interface Affected {
  code: string;
  status: string;
  time: string;
  persons: number;
  zones: string;
  customerName: string | null;
  paid: boolean;
}

const dmy = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;

function Problem({ text }: { text?: string }) {
  return text ? (
    <p role="alert" className="text-base font-medium text-danger">
      {text}
    </p>
  ) : null;
}

/**
 * Cerrar un día o un tramo con reservas (plan de la etapa 4, paso RS12): qué se cierra, a quiénes
 * afecta, pasarlas o cancelarlas, y avisarles.
 */
export function ClosingWizard({
  locationId,
  locations,
  zones,
  today,
  initial,
  canChange,
}: {
  locationId: string;
  locations: { id: string; name: string }[];
  zones: { id: string; name: string }[];
  today: string;
  initial: { date: string | null; zoneId: string | null };
  /** Con `bookings.cancel`: puede pasarlas o cancelarlas en bloque. */
  canChange: boolean;
}) {
  const router = useRouter();
  const uid = React.useId();
  const [date, setDate] = React.useState(initial.date ?? "");
  const [zoneId, setZoneId] = React.useState(initial.zoneId ?? "");
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [affected, setAffected] = React.useState<Affected[] | null>(null);
  const [closed, setClosed] = React.useState(false);
  const [target, setTarget] = React.useState("");
  const [results, setResults] = React.useState<BulkResult[] | null>(null);
  const [confirming, setConfirming] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const wholeDay = from === "" && to === "";

  const scope = {
    locationId,
    date,
    zoneId: zoneId || null,
    timeFrom: from || null,
    timeTo: to || null,
  };

  /** Cambiar qué se cierra vuelve al primer paso. */
  function edit<T>(set: (value: T) => void) {
    return (value: T) => {
      set(value);
      setAffected(null);
      setError(undefined);
    };
  }

  async function run<T>(
    action: () => Promise<
      | { ok: true; data: T }
      | { ok: false; message: string; fieldErrors?: Record<string, string[] | undefined> }
    >,
    done: (data: T) => void,
  ) {
    if (pending) return;
    setPending(true);
    setError(undefined);
    const result = await action();
    setPending(false);
    if (!result.ok) {
      const first = result.fieldErrors ? Object.values(result.fieldErrors)[0]?.[0] : undefined;
      return setError(first ?? result.message);
    }
    done(result.data);
  }

  const view = () => {
    if (!date) return setError("Elegí la fecha.");
    if (!reason.trim()) return setError("Falta el motivo");
    void run(() => getClosureAffectedAction(scope), setAffected);
  };
  const close = () =>
    void run(
      () => closeDayWithBookingsAction({ ...scope, reason }),
      () => {
        setClosed(true);
        router.refresh();
      },
    );

  const codes = (results ? results.filter((r) => !r.ok) : (affected ?? [])).map((b) => b.code);
  const move = () => {
    if (!target) return setError("Elegí a qué día pasarlas.");
    if (target === date) return setError("Elegí un día distinto del que cerrás.");
    void run(() => bulkReprogramBookingsAction({ locationId, codes, date: target }), merge);
  };
  const cancel = () => {
    setConfirming(false);
    void run(() => bulkCancelBookingsAction({ locationId, codes, reason }), merge);
  };
  function merge(next: BulkResult[]) {
    setResults((before) => [
      ...(before ?? []).filter((r) => !next.some((n) => n.code === r.code)),
      ...next,
    ]);
  }

  if (!closed)
    return (
      <div className="flex flex-col gap-4">
        <Card className="flex flex-col gap-3">
          <CardTitle>1. Qué se cierra</CardTitle>
          {locations.length > 1 ? (
            <Select
              id={`${uid}-location`}
              label="Sede"
              value={locationId}
              options={locations.map((l) => ({ value: l.id, label: l.name }))}
              onChange={(event) => router.push(`/admin/reservas/cierre?sede=${event.target.value}`)}
            />
          ) : null}
          <DateField
            id={`${uid}-date`}
            label="Fecha"
            min={today}
            value={date}
            onChange={(event) => edit(setDate)(event.target.value)}
          />
          <TimeRangeField
            id={`${uid}-hours`}
            from={from}
            to={to}
            allDay
            onChange={(nextFrom, nextTo) => {
              setFrom(nextFrom);
              setTo(nextTo);
              setAffected(null);
              setError(undefined);
            }}
          />
          <Select
            id={`${uid}-zone`}
            label="Zona"
            value={zoneId}
            options={[
              { value: "", label: "Todas las zonas" },
              ...zones.map((z) => ({ value: z.id, label: z.name })),
            ]}
            onChange={(event) => edit(setZoneId)(event.target.value)}
          />
          <TextField
            id={`${uid}-reason`}
            label="Motivo"
            hint="Lo ven los clientes."
            maxLength={120}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
          {affected === null ? (
            <>
              <Problem text={error} />
              <Button disabled={pending} onClick={view}>
                Ver las reservas afectadas
              </Button>
            </>
          ) : null}
        </Card>
        {affected ? (
          <Card className="flex flex-col gap-3">
            <CardTitle>2. Reservas afectadas ({affected.length})</CardTitle>
            <AffectedList affected={affected} />
            <Problem text={error} />
            <Button disabled={pending} onClick={close}>
              {wholeDay && !zoneId ? "Cerrar el día" : "Cerrar ese tramo"}
            </Button>
          </Card>
        ) : null}
      </div>
    );

  const waiting = affected!.filter((b) => !results?.some((r) => r.code === b.code && r.ok));
  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-2">
        <CardTitle>Cerrado el {dmy(date)}</CardTitle>
        <CardText>Ya no se venden esos turnos.</CardText>
      </Card>
      {waiting.length > 0 ? (
        <Card className="flex flex-col gap-3">
          <CardTitle>3. Qué hacer con las reservas ({waiting.length})</CardTitle>
          <AffectedList affected={waiting} results={results} />
          {canChange ? (
            <>
              <DateField
                id={`${uid}-target`}
                label="Pasarlas a otro día"
                hint="Cada una va a la misma hora y zona, si hay lugar."
                min={today}
                value={target}
                onChange={(event) => setTarget(event.target.value)}
              />
              <Problem text={error} />
              <div className="flex flex-wrap gap-2">
                <Button disabled={pending} onClick={move}>
                  Pasarlas a otro día
                </Button>
                <Button variant="outline" disabled={pending} onClick={() => setConfirming(true)}>
                  Cancelarlas
                </Button>
              </div>
            </>
          ) : (
            <CardText>Para pasarlas o cancelarlas hace falta el permiso de cancelar.</CardText>
          )}
        </Card>
      ) : (
        <CardText>No queda ninguna reserva por resolver.</CardText>
      )}
      {results?.some((r) => r.ok) ? (
        <Card className="flex flex-col gap-3">
          <CardTitle>4. Avisar</CardTitle>
          <ul className="flex flex-col gap-2">
            {results
              .filter((r) => r.ok)
              .map((r) => (
                <li key={r.code} className="flex flex-wrap items-center gap-2">
                  <Link href={`/admin/reservas/${r.code}`} className="font-semibold underline">
                    {r.code}
                  </Link>
                  <span className="mr-auto">{r.message}</span>
                  {r.whatsappUrl ? (
                    <WhatsappNotice code={r.code} url={r.whatsappUrl} />
                  ) : (
                    <span className="text-sm text-muted-foreground">
                      {affected!.find((b) => b.code === r.code)?.customerName
                        ? "Se le avisa por email"
                        : "Sin datos de contacto"}
                    </span>
                  )}
                </li>
              ))}
          </ul>
        </Card>
      ) : null}
      <ConfirmDialog
        open={confirming}
        title="Cancelar las reservas"
        message={`Se cancelan ${codes.length}. Las pagadas quedan para devolver.`}
        confirmLabel="Cancelarlas"
        cancelLabel="Volver"
        destructive
        onConfirm={cancel}
        onCancel={() => setConfirming(false)}
      />
    </div>
  );
}

function AffectedList({
  affected,
  results,
}: {
  affected: Affected[];
  results?: BulkResult[] | null;
}) {
  return (
    <CardList
      items={affected}
      getKey={(b) => b.code}
      empty={{ title: "No hay reservas afectadas" }}
      renderItem={(b) => {
        const failed = results?.find((r) => r.code === b.code && !r.ok);
        return (
          <div className="flex flex-col gap-1 rounded-ui border border-border p-3">
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`/admin/reservas/${b.code}`} className="mr-auto font-semibold underline">
                {b.time} · {b.code}
              </Link>
              <StatusBadge tone={b.paid ? "success" : "warning"}>
                {b.paid ? "Pagada" : "Sin pagar"}
              </StatusBadge>
            </div>
            <p className="text-sm">
              {b.customerName ?? "Sin datos"} · {b.persons}{" "}
              {b.persons === 1 ? "persona" : "personas"} · {b.zones}
            </p>
            {failed ? (
              <p className="text-sm font-medium text-danger">No se pudo: {failed.message}</p>
            ) : null}
          </div>
        );
      }}
    />
  );
}
