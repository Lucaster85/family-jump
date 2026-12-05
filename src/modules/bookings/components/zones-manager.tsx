"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import {
  describeFallback,
  describeZone,
  TURNOVER_OPTIONS,
  ZONE_COLOR_LABELS,
  ZONE_COLORS,
  type ZoneColor,
} from "@/core/bookings/zones";
import { HOLIDAY_MODES, HOLIDAY_MODE_LABELS, type HolidayMode } from "@/core/pricing/window";
import {
  BottomSheet,
  Button,
  Card,
  CardList,
  CardText,
  CardTitle,
  ConfirmDialog,
  DateField,
  EmptyState,
  FoldSection,
  ReorderButtons,
  Select,
  TextField,
  TimeRangeField,
  WeekdayPicker,
  ZoneSwatch,
  icons,
  moveItem,
  useToast,
} from "@/ui";
import {
  archiveSlotTemplateAction,
  archiveZoneAction,
  reorderSlotTemplatesAction,
  reorderZonesAction,
  saveSlotTemplateAction,
  saveZoneAction,
} from "../actions/zone-actions";

export interface ZoneView {
  id: string;
  name: string;
  capacity: number;
  turnoverMinutes: number;
  color: ZoneColor;
  jumps: number;
}

export interface SlotTemplateView {
  id: string;
  name: string;
  weekdays: string;
  timeFrom: string | null;
  timeTo: string | null;
  dateFrom: string | null;
  dateTo: string | null;
  holidayMode: HolidayMode;
  capacity: number | null;
  turnoverMinutes: number | null;
  summary: string;
  values: string;
}

type Result = { ok: true } | { ok: false; message: string; fieldErrors?: Record<string, string[]> };

interface ZoneForm {
  id?: string;
  name: string;
  capacity: string;
  turnoverMinutes: string;
  color: ZoneColor;
}

interface TemplateForm {
  id?: string;
  name: string;
  weekdays: string;
  timeFrom: string;
  timeTo: string;
  dateFrom: string;
  dateTo: string;
  holidayMode: HolidayMode;
  capacity: string;
  turnoverMinutes: string;
}

const turnoverOptions = TURNOVER_OPTIONS.map((minutes) => ({
  value: String(minutes),
  label: `${minutes} minutos`,
}));

function useRun() {
  const router = useRouter();
  const toast = useToast();
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[] | undefined>>();
  async function run(task: () => Promise<Result>, done?: string) {
    if (pending) return false;
    setPending(true);
    setError(undefined);
    setFieldErrors(undefined);
    const result = await task();
    setPending(false);
    if (!result.ok) {
      setFieldErrors(result.fieldErrors);
      const first = result.fieldErrors ? Object.values(result.fieldErrors)[0]?.[0] : undefined;
      setError(first ?? result.message);
      return false;
    }
    if (done) toast.show(done, "success");
    router.refresh();
    return true;
  }
  const clear = () => {
    setError(undefined);
    setFieldErrors(undefined);
  };
  return { run, pending, error, fieldErrors, clear };
}

function Alert({ message }: { message?: string }) {
  return message ? (
    <p role="alert" className="text-base font-medium text-danger">
      {message}
    </p>
  ) : null;
}

/**
 * Zonas y aforo (plan de la etapa 4, paso RS1): las zonas de la sede en orden y, al tocar una, sus
 * reglas de aforo ("se usa la primera que coincide").
 */
export function ZonesManager({
  locationId,
  locations,
  zones,
  selected,
  templates,
  slotsPreview,
}: {
  locationId: string;
  /** Sedes activas: el selector aparece solo si hay más de una. */
  locations: { id: string; name: string }[];
  zones: ZoneView[];
  selected: ZoneView | null;
  templates: SlotTemplateView[];
  /** La vista de las franjas de una semana (desde RS2). */
  slotsPreview?: React.ReactNode;
}) {
  const router = useRouter();
  const uid = React.useId();
  const { run, pending, error, fieldErrors, clear } = useRun();
  const [form, setForm] = React.useState<ZoneForm | null>(null);
  const [archiving, setArchiving] = React.useState<ZoneView | null>(null);

  const fieldError = (name: string) => fieldErrors?.[`zone.${name}`]?.[0];
  const set = (patch: Partial<ZoneForm>) => setForm((f) => (f ? { ...f, ...patch } : f));

  async function save() {
    if (!form) return;
    const ok = await run(
      () =>
        saveZoneAction({
          id: form.id,
          zone: {
            locationId,
            name: form.name,
            capacity: form.capacity,
            turnoverMinutes: form.turnoverMinutes,
            color: form.color,
          },
        }),
      "Zona guardada",
    );
    if (ok) setForm(null);
  }

  return (
    <div className="flex flex-col gap-6">
      {locations.length > 1 ? (
        <Select
          id={`${uid}-location`}
          label="Sede"
          options={locations.map((l) => ({ value: l.id, label: l.name }))}
          value={locationId}
          onChange={(event) => router.push(`/admin/reservas/zonas?sede=${event.target.value}`)}
        />
      ) : null}

      <section className="flex flex-col gap-3" aria-label="Zonas">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="mr-auto text-lg font-semibold">Zonas</h2>
          <Button
            onClick={() => {
              clear();
              setForm({ name: "", capacity: "", turnoverMinutes: "10", color: "blue" });
            }}
          >
            <icons.Plus className="size-5" aria-hidden /> Nueva zona
          </Button>
        </div>
        {error && !form && !archiving ? <Alert message={error} /> : null}
        <CardList
          items={zones}
          getKey={(zone) => zone.id}
          empty={{
            title: "Todavía no hay zonas",
            description:
              "Una zona es un área con su propia capacidad, por ejemplo «Área principal» o «Kids Zone».",
          }}
          renderItem={(zone) => {
            const index = zones.indexOf(zone);
            const isSelected = selected?.id === zone.id;
            return (
              <Card className={isSelected ? "border-brand" : undefined}>
                <div className="flex flex-col gap-2">
                  <Link
                    href={`/admin/reservas/zonas?sede=${locationId}&zona=${zone.id}`}
                    className="flex min-h-11 items-center gap-3"
                    aria-current={isSelected ? "true" : undefined}
                  >
                    <ZoneSwatch color={zone.color} />
                    <CardTitle className="min-w-0 break-words">{zone.name}</CardTitle>
                  </Link>
                  <CardText className="text-sm">
                    {describeZone(zone)} ·{" "}
                    {zone.jumps === 0
                      ? "sin saltos"
                      : zone.jumps === 1
                        ? "1 salto"
                        : `${zone.jumps} saltos`}
                  </CardText>
                  <div className="flex flex-wrap items-center gap-2">
                    <ReorderButtons
                      name={zone.name}
                      index={index}
                      count={zones.length}
                      disabled={pending}
                      onMove={(direction) =>
                        void run(() =>
                          reorderZonesAction({
                            locationId,
                            ids: moveItem(zones, index, direction).map((z) => z.id),
                          }),
                        )
                      }
                    />
                    <Button
                      variant="outline"
                      aria-label={`Editar ${zone.name}`}
                      onClick={() => {
                        clear();
                        setForm({
                          id: zone.id,
                          name: zone.name,
                          capacity: String(zone.capacity),
                          turnoverMinutes: String(zone.turnoverMinutes),
                          color: zone.color,
                        });
                      }}
                    >
                      Editar
                    </Button>
                    <Button
                      variant="ghost"
                      aria-label={`Archivar ${zone.name}`}
                      onClick={() => {
                        clear();
                        setArchiving(zone);
                      }}
                    >
                      Archivar
                    </Button>
                  </div>
                </div>
              </Card>
            );
          }}
        />
      </section>

      {selected ? (
        <TemplatesSection zone={selected} templates={templates} slotsPreview={slotsPreview} />
      ) : null}

      <BottomSheet
        open={form !== null}
        onOpenChange={(open) => !open && !pending && setForm(null)}
        title={form?.id ? "Editar zona" : "Nueva zona"}
        footer={
          <Button disabled={pending} onClick={() => void save()}>
            Guardar
          </Button>
        }
      >
        {form ? (
          <div className="flex flex-col gap-4">
            <TextField
              id={`${uid}-name`}
              label="Nombre"
              maxLength={60}
              required
              value={form.name}
              error={fieldError("name")}
              hint="Por ejemplo, «Área principal» o «Kids Zone»."
              onChange={(event) => set({ name: event.target.value })}
            />
            <TextField
              id={`${uid}-capacity`}
              label="Capacidad"
              inputMode="numeric"
              required
              value={form.capacity}
              error={fieldError("capacity")}
              hint="Cuántas personas pueden saltar a la vez."
              onChange={(event) => set({ capacity: event.target.value.replace(/\D/g, "") })}
            />
            <Select
              id={`${uid}-turnover`}
              label="Recambio"
              options={turnoverOptions}
              value={form.turnoverMinutes}
              hint="Minutos entre un turno y el siguiente: con 10, el turno de las 15 termina a las 15:50."
              onChange={(event) => set({ turnoverMinutes: event.target.value })}
            />
            <Select
              id={`${uid}-color`}
              label="Color en el tablero"
              options={ZONE_COLORS.map((color) => ({
                value: color,
                label: ZONE_COLOR_LABELS[color],
              }))}
              value={form.color}
              onChange={(event) => set({ color: event.target.value as ZoneColor })}
            />
            <Alert message={error} />
          </div>
        ) : null}
      </BottomSheet>

      <ConfirmDialog
        open={archiving !== null}
        title={archiving ? `Archivar «${archiving.name}»` : "Archivar"}
        message="La zona deja de aparecer y no se generan más franjas. Lo que ya pasó no cambia."
        confirmLabel="Archivar"
        pending={pending}
        onConfirm={() => {
          if (!archiving) return;
          void run(() => archiveZoneAction({ id: archiving.id }), "Zona archivada").then((ok) => {
            if (ok) {
              setArchiving(null);
              if (selected?.id === archiving.id)
                router.push(`/admin/reservas/zonas?sede=${locationId}`);
            }
          });
        }}
        onCancel={() => setArchiving(null)}
      >
        <Alert message={error} />
      </ConfirmDialog>
    </div>
  );
}

const EMPTY_TEMPLATE: TemplateForm = {
  name: "",
  weekdays: "67",
  timeFrom: "",
  timeTo: "",
  dateFrom: "",
  dateTo: "",
  holidayMode: "as_weekday",
  capacity: "",
  turnoverMinutes: "",
};

/** Las reglas de aforo de una zona, como las reglas de precio. */
function TemplatesSection({
  zone,
  templates,
  slotsPreview,
}: {
  zone: ZoneView;
  templates: SlotTemplateView[];
  slotsPreview?: React.ReactNode;
}) {
  const uid = React.useId();
  const { run, pending, error, fieldErrors, clear } = useRun();
  const [form, setForm] = React.useState<TemplateForm | null>(null);
  const [archiving, setArchiving] = React.useState<SlotTemplateView | null>(null);
  const fieldError = (name: string) => fieldErrors?.[`template.${name}`]?.[0];
  const set = (patch: Partial<TemplateForm>) => setForm((f) => (f ? { ...f, ...patch } : f));

  async function save() {
    if (!form) return;
    const ok = await run(
      () =>
        saveSlotTemplateAction({
          zoneId: zone.id,
          id: form.id,
          template: {
            name: form.name,
            weekdays: form.weekdays,
            timeFrom: form.timeFrom,
            timeTo: form.timeTo,
            dateFrom: form.dateFrom,
            dateTo: form.dateTo,
            holidayMode: form.holidayMode,
            capacity: form.capacity || null,
            turnoverMinutes: form.turnoverMinutes || null,
          },
        }),
      "Regla guardada",
    );
    if (ok) setForm(null);
  }

  return (
    <section className="flex flex-col gap-3" aria-label={`Reglas de aforo de ${zone.name}`}>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="mr-auto flex items-center gap-2 text-lg font-semibold">
          <ZoneSwatch color={zone.color} /> Reglas de aforo de {zone.name}
        </h2>
        <Button
          onClick={() => {
            clear();
            setForm({ ...EMPTY_TEMPLATE });
          }}
        >
          <icons.Plus className="size-5" aria-hidden /> Nueva regla
        </Button>
      </div>
      <p className="text-base text-muted-foreground">{describeFallback(zone)}</p>
      {error && !form && !archiving ? <Alert message={error} /> : null}
      {templates.length === 0 ? (
        <EmptyState
          title="Sin reglas de aforo"
          description="Siempre vale la capacidad de la zona. Cargá una regla para cambiarla un día, en un horario o entre fechas (por ejemplo, en vacaciones)."
        />
      ) : (
        <ol className="flex flex-col gap-3">
          {templates.map((template, index) => (
            <li key={template.id}>
              <Card className="flex flex-col gap-2">
                <div className="flex flex-wrap items-baseline gap-2">
                  <CardTitle className="mr-auto break-words">{template.name}</CardTitle>
                  <span className="text-base font-semibold">{template.values}</span>
                </div>
                <CardText className="text-sm">{template.summary}</CardText>
                <div className="flex flex-wrap items-center gap-2">
                  <ReorderButtons
                    name={template.name}
                    index={index}
                    count={templates.length}
                    disabled={pending}
                    onMove={(direction) =>
                      void run(() =>
                        reorderSlotTemplatesAction({
                          zoneId: zone.id,
                          ids: moveItem(templates, index, direction).map((t) => t.id),
                        }),
                      )
                    }
                  />
                  <Button
                    variant="outline"
                    aria-label={`Editar ${template.name}`}
                    onClick={() => {
                      clear();
                      setForm({
                        id: template.id,
                        name: template.name,
                        weekdays: template.weekdays,
                        timeFrom: template.timeFrom ?? "",
                        timeTo: template.timeTo ?? "",
                        dateFrom: template.dateFrom ?? "",
                        dateTo: template.dateTo ?? "",
                        holidayMode: template.holidayMode,
                        capacity: template.capacity === null ? "" : String(template.capacity),
                        turnoverMinutes:
                          template.turnoverMinutes === null ? "" : String(template.turnoverMinutes),
                      });
                    }}
                  >
                    Editar
                  </Button>
                  <Button
                    variant="ghost"
                    aria-label={`Archivar ${template.name}`}
                    onClick={() => {
                      clear();
                      setArchiving(template);
                    }}
                  >
                    Archivar
                  </Button>
                </div>
              </Card>
            </li>
          ))}
        </ol>
      )}

      {slotsPreview}

      <BottomSheet
        open={form !== null}
        onOpenChange={(open) => !open && !pending && setForm(null)}
        title={form?.id ? "Editar regla de aforo" : "Nueva regla de aforo"}
        footer={
          <Button disabled={pending} onClick={() => void save()}>
            Guardar
          </Button>
        }
      >
        {form ? (
          <div className="flex flex-col gap-4">
            <TextField
              id={`${uid}-name`}
              label="Nombre"
              maxLength={60}
              required
              value={form.name}
              error={fieldError("name")}
              hint="Por ejemplo, «Sábados de 15 a 19» o «Vacaciones de invierno»."
              onChange={(event) => set({ name: event.target.value })}
            />
            <WeekdayPicker
              id={`${uid}-days`}
              value={form.weekdays}
              error={fieldError("weekdays")}
              onChange={(weekdays) => set({ weekdays })}
            />
            <Select
              id={`${uid}-holidays`}
              label="Feriados"
              options={HOLIDAY_MODES.map((mode) => ({
                value: mode,
                label: HOLIDAY_MODE_LABELS[mode],
              }))}
              value={form.holidayMode}
              hint="«También todos los feriados» sin días elegidos: vale solo los feriados."
              onChange={(event) => set({ holidayMode: event.target.value as HolidayMode })}
            />
            <TimeRangeField
              id={`${uid}-time`}
              label="Horario"
              allDay
              from={form.timeFrom}
              to={form.timeTo}
              error={fieldError("timeTo") ?? fieldError("timeFrom")}
              hint="Vale para los turnos que empiezan desde la hora de inicio y antes de la de fin."
              onChange={(timeFrom, timeTo) => set({ timeFrom, timeTo })}
            />
            <FoldSection
              title="Solo entre estas fechas"
              defaultOpen={Boolean(form.dateFrom || form.dateTo)}
            >
              <div className="grid grid-cols-2 gap-3">
                <DateField
                  id={`${uid}-from`}
                  label="Desde"
                  value={form.dateFrom}
                  onChange={(event) => set({ dateFrom: event.target.value })}
                />
                <DateField
                  id={`${uid}-to`}
                  label="Hasta"
                  value={form.dateTo}
                  error={fieldError("dateTo")}
                  onChange={(event) => set({ dateTo: event.target.value })}
                />
              </div>
            </FoldSection>
            <TextField
              id={`${uid}-capacity`}
              label="Capacidad"
              inputMode="numeric"
              value={form.capacity}
              error={fieldError("capacity")}
              hint={`Vacía: la de la zona (${zone.capacity}).`}
              onChange={(event) => set({ capacity: event.target.value.replace(/\D/g, "") })}
            />
            <Select
              id={`${uid}-turnover`}
              label="Recambio"
              placeholder={`El de la zona (${zone.turnoverMinutes} minutos)`}
              options={turnoverOptions}
              value={form.turnoverMinutes}
              onChange={(event) => set({ turnoverMinutes: event.target.value })}
            />
            <Alert message={error} />
          </div>
        ) : null}
      </BottomSheet>

      <ConfirmDialog
        open={archiving !== null}
        title={archiving ? `Archivar «${archiving.name}»` : "Archivar"}
        message="La regla deja de aplicarse en las franjas que se generen desde ahora."
        confirmLabel="Archivar"
        pending={pending}
        onConfirm={() => {
          if (!archiving) return;
          void run(
            () => archiveSlotTemplateAction({ zoneId: zone.id, id: archiving.id }),
            "Regla archivada",
          ).then((ok) => {
            if (ok) setArchiving(null);
          });
        }}
        onCancel={() => setArchiving(null)}
      >
        <Alert message={error} />
      </ConfirmDialog>
    </section>
  );
}
