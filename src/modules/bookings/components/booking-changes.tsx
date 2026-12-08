"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import {
  BottomSheet,
  Button,
  ConfirmDialog,
  DayNavigator,
  SlotPicker,
  TextField,
  useToast,
  type SlotOption,
} from "@/ui";
import type { ActionResult } from "@/modules/_shared/errors";
import {
  cancelBookingAction,
  quoteReprogramAction,
  reprogramBookingAction,
} from "../actions/change-actions";
import { quoteMyReprogramAction, reprogramMyBookingAction } from "../actions/portal-actions";

type QuoteDay = (date: string) => Promise<ActionResult<SlotOption[]>>;
type Apply = (startsAt: string, idempotencyKey: string) => Promise<ActionResult<unknown>>;

/**
 * Elegir el nuevo día y hora de una reserva (plan de la etapa 4, paso RS10): las horas llegan del
 * servidor con su diferencia de precio. La usan el sistema interno y "Mis reservas".
 */
function ReprogramSheet({
  open,
  onClose,
  today,
  initialDate,
  quote,
  apply,
  help,
}: {
  open: boolean;
  onClose: () => void;
  today: string;
  initialDate: string;
  quote: QuoteDay;
  apply: Apply;
  help?: React.ReactNode;
}) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [date, setDate] = React.useState(initialDate < today ? today : initialDate);
  const [loaded, setLoaded] = React.useState<{
    date: string;
    result: ActionResult<SlotOption[]>;
  } | null>(null);
  const [startsAt, setStartsAt] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string>();
  const [pending, setPending] = React.useState(false);
  const [key, setKey] = React.useState(() => crypto.randomUUID());
  const quoteRef = React.useRef(quote);
  React.useEffect(() => {
    quoteRef.current = quote;
  });
  React.useEffect(() => {
    if (!open) return;
    let alive = true;
    void quoteRef.current(date).then((result) => {
      if (alive) setLoaded({ date, result });
    });
    return () => {
      alive = false;
    };
  }, [date, open]);
  const current = loaded?.date === date ? loaded.result : null;

  async function save() {
    if (pending || !startsAt) return;
    setPending(true);
    setError(undefined);
    const result = await apply(startsAt, key);
    setPending(false);
    setKey(crypto.randomUUID());
    if (!result.ok) return setError(result.message);
    toast.show("Listo, cambiamos el día y la hora", "success");
    onClose();
    router.refresh();
  }

  return (
    <BottomSheet
      open={open}
      onOpenChange={(next) => !next && !pending && onClose()}
      title="Cambiar día u hora"
      footer={
        <Button disabled={!startsAt || pending} onClick={() => void save()}>
          Cambiar
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <DayNavigator
          id={`${uid}-date`}
          value={date}
          today={today}
          onChange={(next) => {
            setDate(next);
            setStartsAt(null);
            setError(undefined);
          }}
        />
        {current === null ? (
          <p className="text-base text-muted-foreground">Cargando las horas…</p>
        ) : current.ok ? (
          <SlotPicker
            label="Nueva hora"
            options={current.data}
            value={startsAt}
            onChange={setStartsAt}
          />
        ) : (
          <p role="alert" className="text-base font-medium text-danger">
            {current.message}
          </p>
        )}
        {error ? (
          <p role="alert" className="text-base font-medium text-danger">
            {error}
          </p>
        ) : null}
        {help}
      </div>
    </BottomSheet>
  );
}

/** "Reprogramar" y "Cancelar" en el detalle de una reserva del sistema interno (`bookings.cancel`). */
export function BookingChangeButtons({
  code,
  today,
  date,
  canReprogram,
}: {
  code: string;
  today: string;
  date: string;
  canReprogram: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [moving, setMoving] = React.useState(false);
  const [cancelling, setCancelling] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState<string>();
  const [pending, setPending] = React.useState(false);
  const [key, setKey] = React.useState(() => crypto.randomUUID());

  async function cancel() {
    if (pending) return;
    if (!reason.trim()) return setError("Falta el motivo");
    setPending(true);
    setError(undefined);
    const result = await cancelBookingAction({ code, reason }, { idempotencyKey: key });
    setPending(false);
    setKey(crypto.randomUUID());
    if (!result.ok) return setError(result.message);
    toast.show("Reserva cancelada", "success");
    setCancelling(false);
    router.refresh();
  }

  return (
    <>
      {canReprogram ? (
        <Button variant="outline" onClick={() => setMoving(true)}>
          Reprogramar
        </Button>
      ) : null}
      <Button variant="outline" onClick={() => setCancelling(true)}>
        Cancelar
      </Button>
      {moving ? (
        <ReprogramSheet
          open
          onClose={() => setMoving(false)}
          today={today}
          initialDate={date}
          quote={(day) => quoteReprogramAction({ code, date: day })}
          apply={(startsAt, idempotencyKey) =>
            reprogramBookingAction({ code, startsAt }, { idempotencyKey })
          }
        />
      ) : null}
      <ConfirmDialog
        open={cancelling}
        title="Cancelar la reserva"
        message="Se liberan los lugares y se anula la venta con una nota de crédito. Si ya pagó, queda para devolver."
        confirmLabel="Cancelar la reserva"
        cancelLabel="Volver"
        destructive
        pending={pending}
        onConfirm={() => void cancel()}
        onCancel={() => {
          setCancelling(false);
          setError(undefined);
        }}
      >
        <TextField
          id={`${uid}-reason`}
          label="Motivo"
          hint="El cliente lo ve en Mis reservas."
          maxLength={200}
          value={reason}
          error={error}
          onChange={(event) => setReason(event.target.value)}
        />
      </ConfirmDialog>
    </>
  );
}

/** "Cambiar día u hora" en "Mis reservas": solo las horas que no suben el precio. */
export function MyReprogramButton({
  code,
  today,
  date,
  whatsapp,
}: {
  code: string;
  today: string;
  date: string;
  whatsapp: string | null;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Cambiar día u hora
      </Button>
      {open ? (
        <ReprogramSheet
          open
          onClose={() => setOpen(false)}
          today={today}
          initialDate={date}
          quote={(day) => quoteMyReprogramAction({ code, date: day })}
          apply={(startsAt, idempotencyKey) =>
            reprogramMyBookingAction({ code, startsAt }, { idempotencyKey })
          }
          help={
            whatsapp ? (
              <a href={whatsapp} className="text-base font-semibold text-brand underline">
                ¿Querés una hora que cuesta más? Escribinos por WhatsApp
              </a>
            ) : null
          }
        />
      ) : null}
    </>
  );
}
