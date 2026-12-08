"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import {
  BottomSheet,
  Button,
  Card,
  CardText,
  CardTitle,
  ConfirmDialog,
  DateField,
  EmptyState,
  Select,
  StatusBadge,
  TextField,
  TimeRangeField,
  useToast,
  WarningLink,
} from "@/ui";
import {
  deleteCalendarExceptionAction,
  deleteHolidayAction,
  saveCalendarExceptionAction,
  saveHolidayAction,
} from "../actions/schedule-actions";
import type { CalendarEntry } from "../queries/schedule";

const WEEKDAYS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

function formatDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${weekday} ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}`;
}

function describe(entry: CalendarEntry): string {
  const parts: string[] = [];
  if (entry.holidayName) parts.push(`Feriado: ${entry.holidayName}`);
  if (entry.exception?.type === "closed") parts.push("Cerrado");
  else if (entry.exception)
    parts.push(`Horario especial ${entry.exception.opensAt} a ${entry.exception.closesAt}`);
  else parts.push("Horario habitual");
  if (entry.exception?.description) parts.push(entry.exception.description);
  return parts.join(" · ");
}

type Mode = "habitual" | "closed" | "special_hours";

/**
 * Una sola lista por fecha con feriados y días especiales de la sede. Al tocar una fila se define
 * "ese día: horario habitual, cerrado u horario especial".
 */
export function CalendarManager({
  locationId,
  entries,
  importHref,
}: {
  locationId: string;
  entries: CalendarEntry[];
  importHref: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [sheet, setSheet] = React.useState<"holiday" | "day" | null>(null);
  const [date, setDate] = React.useState("");
  const [name, setName] = React.useState("");
  const [holidayId, setHolidayId] = React.useState<string | undefined>();
  const [mode, setMode] = React.useState<Mode>("habitual");
  const [opensAt, setOpensAt] = React.useState("14:00");
  const [closesAt, setClosesAt] = React.useState("20:00");
  const [description, setDescription] = React.useState("");
  const [error, setError] = React.useState<string | undefined>();
  const [pending, setPending] = React.useState(false);
  const [removing, setRemoving] = React.useState<CalendarEntry | null>(null);
  const [outside, setOutside] = React.useState<{ text: string; href: string }>();

  function reset(entry?: CalendarEntry) {
    setDate(entry?.date ?? "");
    setName(entry?.holidayName ?? "");
    setHolidayId(entry?.holidayId ?? undefined);
    setMode(entry?.exception ? entry.exception.type : "habitual");
    setOpensAt(entry?.exception?.opensAt ?? "14:00");
    setClosesAt(entry?.exception?.closesAt ?? "20:00");
    setDescription(entry?.exception?.description ?? "");
    setError(undefined);
  }

  const run = async (
    task: () => Promise<{
      ok: boolean;
      message?: string;
      data?: { warning?: string | null } | void;
    }>,
    done: string,
  ) => {
    if (pending) return;
    setPending(true);
    const result = await task();
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    toast.show(done, "success");
    // Etapa 4 (RS2): reservas en franjas que quedan fuera de horario.
    const warning = result.data && "warning" in result.data ? result.data.warning : null;
    setOutside(
      warning
        ? { text: warning, href: `/admin/reservas/cierre?sede=${locationId}&fecha=${date}` }
        : undefined,
    );
    setSheet(null);
    setRemoving(null);
    router.refresh();
  };

  async function saveDayRule() {
    if (mode === "habitual") return deleteCalendarExceptionAction({ locationId, date });
    return saveCalendarExceptionAction({
      locationId,
      date,
      type: mode,
      opensAt: mode === "special_hours" ? opensAt : null,
      closesAt: mode === "special_hours" ? closesAt : null,
      description,
    });
  }

  return (
    <>
      <div className="flex flex-col gap-3">
        {outside ? <WarningLink {...outside} label="Ver y resolver esas reservas" /> : null}
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => {
              reset();
              setSheet("holiday");
            }}
          >
            Agregar feriado
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              reset();
              setMode("special_hours");
              setSheet("day");
            }}
          >
            Agregar día especial
          </Button>
          <a
            className="inline-flex min-h-11 items-center justify-center rounded-ui border border-border px-4 text-base font-semibold"
            href={importHref}
          >
            Importar feriados
          </a>
        </div>
        {entries.length === 0 ? (
          <EmptyState
            title="No hay feriados ni días especiales"
            description="Agregá uno o importá una planilla de feriados."
          />
        ) : (
          <ul className="flex flex-col gap-3">
            {entries.map((entry) => (
              <li key={entry.date}>
                <button
                  type="button"
                  className="w-full text-left"
                  onClick={() => {
                    reset(entry);
                    setSheet(entry.holidayId ? "holiday" : "day");
                  }}
                >
                  <Card className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <CardTitle>{formatDate(entry.date)}</CardTitle>
                      <CardText>{describe(entry)}</CardText>
                    </div>
                    {entry.holidayName ? <StatusBadge tone="info">Feriado</StatusBadge> : null}
                  </Card>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <BottomSheet
        open={sheet !== null}
        onOpenChange={(value) => !value && setSheet(null)}
        title={
          sheet === "holiday" ? (holidayId ? "Editar feriado" : "Nuevo feriado") : "Día especial"
        }
        footer={
          <>
            {holidayId ? (
              <Button
                variant="danger"
                disabled={pending}
                onClick={() => setRemoving(entries.find((e) => e.holidayId === holidayId) ?? null)}
              >
                Borrar feriado
              </Button>
            ) : null}
            <Button
              disabled={pending || !date || (sheet === "holiday" && !name.trim())}
              onClick={() =>
                run(async () => {
                  if (sheet === "holiday") {
                    const saved = await saveHolidayAction({ id: holidayId, date, name });
                    if (!saved.ok) return saved;
                  }
                  return saveDayRule();
                }, "Guardado")
              }
            >
              Guardar
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <DateField
            id={`${uid}-date`}
            label="Fecha"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          {sheet === "holiday" ? (
            <TextField
              id={`${uid}-name`}
              label="Nombre del feriado"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          ) : null}
          <Select
            id={`${uid}-mode`}
            label="Ese día"
            value={mode}
            onChange={(e) => setMode(e.target.value as Mode)}
            options={[
              { value: "habitual", label: "Horario habitual" },
              { value: "closed", label: "Cerrado" },
              { value: "special_hours", label: "Horario especial" },
            ]}
          />
          {mode === "special_hours" ? (
            <TimeRangeField
              id={`${uid}-hours`}
              fromLabel="Abre"
              toLabel="Cierra"
              from={opensAt}
              to={closesAt}
              onChange={(from, to) => {
                setOpensAt(from);
                setClosesAt(to);
              }}
            />
          ) : null}
          {mode !== "habitual" ? (
            <TextField
              id={`${uid}-d`}
              label="Nota (opcional)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          ) : null}
          {error ? (
            <p role="alert" className="text-sm font-medium text-danger">
              {error}
            </p>
          ) : null}
        </div>
      </BottomSheet>

      <ConfirmDialog
        open={removing !== null}
        destructive
        pending={pending}
        title="¿Borrar el feriado?"
        message={
          removing
            ? `Se borra el feriado del ${formatDate(removing.date)}. El horario de ese día vuelve a ser el habitual salvo que tenga uno especial.`
            : ""
        }
        confirmLabel="Borrar"
        onCancel={() => setRemoving(null)}
        onConfirm={() =>
          removing?.holidayId &&
          run(() => deleteHolidayAction({ id: removing.holidayId! }), "Feriado borrado")
        }
      />
    </>
  );
}
