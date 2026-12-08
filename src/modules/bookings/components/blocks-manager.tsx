"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import {
  BottomSheet,
  Button,
  Card,
  CardList,
  CardText,
  CardTitle,
  ConfirmDialog,
  DateField,
  FilterSelect,
  ListFilters,
  Select,
  StatusBadge,
  TextField,
  TimeRangeField,
  icons,
  useToast,
  WarningLink,
} from "@/ui";
import { liftSlotBlockAction, saveSlotBlockAction } from "../actions/block-actions";

export interface BlockView {
  id: string;
  zoneName: string | null;
  dateFrom: string;
  dateTo: string;
  timeFrom: string | null;
  timeTo: string | null;
  seats: number | null;
  reason: string;
  effect: string;
  lifted: boolean;
}

interface BlockForm {
  zoneId: string;
  dateFrom: string;
  dateTo: string;
  timeFrom: string;
  timeTo: string;
  kind: "close" | "seats";
  seats: string;
  reason: string;
}

const dmy = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;

/** "Sábado 12/12" o "del 12/12/2026 al 14/12/2026"; "de 15:00 a 17:00" o "todo el día". */
export function describeBlockWhen(
  block: Pick<BlockView, "dateFrom" | "dateTo" | "timeFrom" | "timeTo">,
) {
  const dates =
    block.dateFrom === block.dateTo
      ? dmy(block.dateFrom)
      : `del ${dmy(block.dateFrom)} al ${dmy(block.dateTo)}`;
  const hours =
    block.timeFrom && block.timeTo ? `de ${block.timeFrom} a ${block.timeTo}` : "todo el día";
  return `${dates} · ${hours}`;
}

/**
 * Bloqueos (plan de la etapa 4, paso RS2): los activos o los levantados, y "Nuevo bloqueo". Un bloqueo
 * resta lugares o cierra (una zona o todas), en fechas y horas.
 */
export function BlocksManager({
  locationId,
  locations,
  zones,
  blocks,
  state,
  today,
  prefill,
}: {
  /** Desde el tablero: la fecha, la hora y la zona del turno tocado (abre "Nuevo bloqueo"). */
  prefill?: { date: string; time: string | null; zoneId: string | null };
  locationId: string;
  locations: { id: string; name: string }[];
  zones: { id: string; name: string }[];
  blocks: BlockView[];
  state: "active" | "lifted";
  today: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [form, setForm] = React.useState<BlockForm | null>(() =>
    prefill
      ? {
          zoneId: prefill.zoneId ?? "",
          dateFrom: prefill.date,
          dateTo: prefill.date,
          timeFrom: prefill.time ?? "",
          timeTo: prefill.time
            ? `${String(Number(prefill.time.slice(0, 2)) + 1).padStart(2, "0")}:00`
            : "",
          kind: "close",
          seats: "",
          reason: "",
        }
      : null,
  );
  const [lifting, setLifting] = React.useState<BlockView | null>(null);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const [overbooked, setOverbooked] = React.useState<{ text: string; href: string }>();
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[] | undefined>>();
  const fieldError = (name: string) => fieldErrors?.[`block.${name}`]?.[0];
  const set = (patch: Partial<BlockForm>) => setForm((f) => (f ? { ...f, ...patch } : f));
  const go = (next: { sede?: string; estado?: string }) => {
    const params = new URLSearchParams();
    params.set("sede", next.sede ?? locationId);
    const estado = next.estado ?? (state === "lifted" ? "levantados" : "");
    if (estado) params.set("estado", estado);
    router.push(`/admin/reservas/bloqueos?${params.toString()}`);
  };

  async function save() {
    if (!form || pending) return;
    setPending(true);
    setError(undefined);
    setFieldErrors(undefined);
    const result = await saveSlotBlockAction({
      block: {
        locationId,
        zoneId: form.zoneId || null,
        dateFrom: form.dateFrom,
        dateTo: form.dateTo || form.dateFrom,
        timeFrom: form.timeFrom,
        timeTo: form.timeTo,
        seats: form.kind === "close" ? null : form.seats,
        reason: form.reason,
      },
    });
    setPending(false);
    if (!result.ok) {
      setFieldErrors(result.fieldErrors);
      const first = result.fieldErrors ? Object.values(result.fieldErrors)[0]?.[0] : undefined;
      setError(first ?? result.message);
      return;
    }
    toast.show("Bloqueo guardado", "success");
    setOverbooked(
      result.data.warning
        ? {
            text: result.data.warning,
            href: `/admin/reservas/cierre?sede=${locationId}&fecha=${form.dateFrom}&zona=${form.zoneId}`,
          }
        : undefined,
    );
    setForm(null);
    router.refresh();
  }

  async function lift() {
    if (!lifting || pending) return;
    setPending(true);
    setError(undefined);
    const result = await liftSlotBlockAction({ id: lifting.id });
    setPending(false);
    if (!result.ok) return setError(result.message);
    toast.show("Bloqueo levantado", "success");
    setLifting(null);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      {overbooked ? <WarningLink {...overbooked} label="Resolver esas reservas" /> : null}
      {locations.length > 1 ? (
        <Select
          id={`${uid}-location`}
          label="Sede"
          options={locations.map((l) => ({ value: l.id, label: l.name }))}
          value={locationId}
          onChange={(event) => go({ sede: event.target.value })}
        />
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <ListFilters activeCount={state === "lifted" ? 1 : 0} onClear={() => go({ estado: "" })}>
          <FilterSelect
            id={`${uid}-state`}
            label="Estado"
            allLabel="Activos"
            value={state === "lifted" ? "levantados" : ""}
            onChange={(value) => go({ estado: value })}
            options={[{ value: "levantados", label: "Levantados" }]}
          />
        </ListFilters>
        <Button
          className="ml-auto"
          onClick={() => {
            setError(undefined);
            setFieldErrors(undefined);
            setForm({
              zoneId: "",
              dateFrom: today,
              dateTo: today,
              timeFrom: "",
              timeTo: "",
              kind: "close",
              seats: "",
              reason: "",
            });
          }}
        >
          <icons.Plus className="size-5" aria-hidden /> Nuevo bloqueo
        </Button>
      </div>
      <CardList
        items={blocks}
        getKey={(block) => block.id}
        empty={{
          title: state === "lifted" ? "No hay bloqueos levantados" : "No hay bloqueos activos",
          description:
            state === "lifted"
              ? undefined
              : "Un bloqueo resta lugares o cierra un turno: un evento privado, mantenimiento.",
        }}
        renderItem={(block) => (
          <Card className="flex flex-col gap-2">
            <div className="flex flex-wrap items-baseline gap-2">
              <CardTitle className="mr-auto break-words">{block.reason}</CardTitle>
              <StatusBadge tone={block.seats === null ? "danger" : "warning"}>
                {block.effect}
              </StatusBadge>
            </div>
            <CardText className="text-sm">
              {describeBlockWhen(block)} · {block.zoneName ?? "Todas las zonas"}
            </CardText>
            {block.lifted ? null : (
              <div>
                <Button
                  variant="outline"
                  aria-label={`Levantar ${block.reason}`}
                  onClick={() => {
                    setError(undefined);
                    setLifting(block);
                  }}
                >
                  Levantar
                </Button>
              </div>
            )}
          </Card>
        )}
      />

      <BottomSheet
        open={form !== null}
        onOpenChange={(open) => !open && !pending && setForm(null)}
        title="Nuevo bloqueo"
        footer={
          <Button disabled={pending} onClick={() => void save()}>
            Guardar
          </Button>
        }
      >
        {form ? (
          <div className="flex flex-col gap-4">
            <Select
              id={`${uid}-zone`}
              label="Zona"
              placeholder="Todas las zonas"
              options={zones.map((z) => ({ value: z.id, label: z.name }))}
              value={form.zoneId}
              onChange={(event) => set({ zoneId: event.target.value })}
            />
            <div className="grid grid-cols-2 gap-3">
              <DateField
                id={`${uid}-from`}
                label="Desde"
                required
                value={form.dateFrom}
                error={fieldError("dateFrom")}
                onChange={(event) => set({ dateFrom: event.target.value })}
              />
              <DateField
                id={`${uid}-to`}
                label="Hasta"
                required
                value={form.dateTo}
                error={fieldError("dateTo")}
                onChange={(event) => set({ dateTo: event.target.value })}
              />
            </div>
            <TimeRangeField
              id={`${uid}-time`}
              label="Horario"
              allDay
              from={form.timeFrom}
              to={form.timeTo}
              error={fieldError("timeTo") ?? fieldError("timeFrom")}
              hint="Bloquea los turnos que empiezan desde la hora de inicio y antes de la de fin."
              onChange={(timeFrom, timeTo) => set({ timeFrom, timeTo })}
            />
            <Select
              id={`${uid}-kind`}
              label="Qué hace"
              options={[
                { value: "close", label: "Cerrar (no se vende)" },
                { value: "seats", label: "Restar lugares" },
              ]}
              value={form.kind}
              onChange={(event) => set({ kind: event.target.value as BlockForm["kind"] })}
            />
            {form.kind === "seats" ? (
              <TextField
                id={`${uid}-seats`}
                label="Lugares que se restan"
                inputMode="numeric"
                required
                value={form.seats}
                error={fieldError("seats")}
                onChange={(event) => set({ seats: event.target.value.replace(/\D/g, "") })}
              />
            ) : null}
            <TextField
              id={`${uid}-reason`}
              label="Motivo"
              maxLength={120}
              required
              value={form.reason}
              error={fieldError("reason")}
              hint="Por ejemplo, «Cumpleaños privado» o «Mantenimiento»."
              onChange={(event) => set({ reason: event.target.value })}
            />
            {error ? (
              <p role="alert" className="text-base font-medium text-danger">
                {error}
              </p>
            ) : null}
          </div>
        ) : null}
      </BottomSheet>

      <ConfirmDialog
        open={lifting !== null}
        title={lifting ? `Levantar «${lifting.reason}»` : "Levantar"}
        message="Los lugares vuelven a venderse."
        confirmLabel="Levantar"
        pending={pending}
        onConfirm={() => void lift()}
        onCancel={() => setLifting(null)}
      >
        {error ? (
          <p role="alert" className="text-base font-medium text-danger">
            {error}
          </p>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}
