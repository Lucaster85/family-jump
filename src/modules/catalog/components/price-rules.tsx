"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { formatMoney } from "@/core/money";
import { HOLIDAY_MODES, HOLIDAY_MODE_LABELS, type HolidayMode } from "@/core/pricing/window";
import {
  BottomSheet,
  Button,
  Card,
  CardText,
  CardTitle,
  ConfirmDialog,
  DateField,
  EmptyState,
  FoldSection,
  MoneyField,
  PriceWeekMap,
  ReorderButtons,
  Select,
  TextField,
  TimeRangeField,
  WeekdayPicker,
  icons,
  moveItem,
  useToast,
  type PriceMapDay,
} from "@/ui";
import {
  archivePriceRuleAction,
  getWeekMapAction,
  reorderPriceRulesAction,
  savePriceRuleAction,
} from "../actions/price-rule-actions";

export interface PriceRuleView {
  id: string;
  name: string;
  locationId: string | null;
  productVariantId: string | null;
  weekdays: string;
  timeFrom: string | null;
  timeTo: string | null;
  dateFrom: string | null;
  dateTo: string | null;
  holidayMode: HolidayMode;
  price: string;
  summary: string;
}

export interface WeekMapView {
  weekStart: string;
  hours: { start: number; end: number };
  days: PriceMapDay[];
}

interface RuleForm {
  id?: string;
  name: string;
  locationId: string;
  productVariantId: string;
  weekdays: string;
  timeFrom: string;
  timeTo: string;
  dateFrom: string;
  dateTo: string;
  holidayMode: HolidayMode;
  price: string;
}

const EMPTY_RULE: RuleForm = {
  name: "",
  locationId: "",
  productVariantId: "",
  weekdays: "12345",
  timeFrom: "",
  timeTo: "",
  dateFrom: "",
  dateTo: "",
  holidayMode: "as_weekday",
  price: "",
};

/**
 * Pestaña Precios de un producto (paso CA4): el mapa de la semana arriba y las reglas en orden abajo.
 * Se usa la primera regla de la lista que coincide; si ninguna, el precio base (o el de la modalidad).
 */
export function PriceRules({
  productId,
  basePrice,
  variants,
  variantsLabel,
  locations,
  rules,
  initialMap,
  today,
}: {
  productId: string;
  basePrice: string;
  variants: { id: string; name: string }[];
  /** "modalidad" en un paquete, "variante" en el resto. */
  variantsLabel: string;
  /** Sedes activas: el selector aparece solo si hay más de una. */
  locations: { id: string; name: string }[];
  rules: PriceRuleView[];
  initialMap: WeekMapView;
  today: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[] | undefined>>();
  const [form, setForm] = React.useState<RuleForm | null>(null);
  const [archiving, setArchiving] = React.useState<PriceRuleView | null>(null);
  const [map, setMap] = React.useState(initialMap);
  const [mapDate, setMapDate] = React.useState(today);
  const [mapVariant, setMapVariant] = React.useState("");
  const [mapLocation, setMapLocation] = React.useState(locations[0]?.id ?? "");
  const [mapError, setMapError] = React.useState<string>();
  const manyLocations = locations.length > 1;
  const label = variantsLabel;

  async function reloadMap(next: { date?: string; variant?: string; location?: string } = {}) {
    const date = next.date ?? mapDate;
    const variant = next.variant ?? mapVariant;
    const location = next.location ?? mapLocation;
    if (!date) return;
    const result = await getWeekMapAction({
      productId,
      date,
      variantId: variant || null,
      locationId: location || null,
    });
    if (!result.ok) {
      setMapError(result.message);
      return;
    }
    setMapError(undefined);
    setMap(result.data);
  }

  async function run(
    task: () => Promise<
      { ok: true } | { ok: false; message: string; fieldErrors?: Record<string, string[]> }
    >,
    done?: string,
  ) {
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
    await reloadMap();
    return true;
  }

  async function save() {
    if (!form) return;
    const ok = await run(
      () =>
        savePriceRuleAction({
          productId,
          id: form.id,
          rule: {
            name: form.name,
            locationId: form.locationId || null,
            productVariantId: form.productVariantId || null,
            weekdays: form.weekdays,
            timeFrom: form.timeFrom,
            timeTo: form.timeTo,
            dateFrom: form.dateFrom,
            dateTo: form.dateTo,
            holidayMode: form.holidayMode,
            price: form.price,
          },
        }),
      "Regla guardada",
    );
    if (ok) setForm(null);
  }

  const fieldError = (name: string) =>
    fieldErrors?.[`rule.${name}`]?.[0] ?? fieldErrors?.[name]?.[0];
  const set = (patch: Partial<RuleForm>) => setForm((f) => (f ? { ...f, ...patch } : f));

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-3" aria-label="Mapa de precios de la semana">
        <h2 className="text-lg font-semibold">Precios de la semana</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <DateField
            id={`${uid}-week`}
            label="Semana del"
            value={mapDate}
            onChange={(event) => {
              setMapDate(event.target.value);
              void reloadMap({ date: event.target.value });
            }}
          />
          {manyLocations ? (
            <Select
              id={`${uid}-map-location`}
              label="Sede"
              options={locations.map((l) => ({ value: l.id, label: l.name }))}
              value={mapLocation}
              onChange={(event) => {
                setMapLocation(event.target.value);
                void reloadMap({ location: event.target.value });
              }}
            />
          ) : null}
          {variants.length > 0 ? (
            <Select
              id={`${uid}-map-variant`}
              label={label.replace(/^./, (c) => c.toUpperCase())}
              placeholder="Sin elegir"
              options={variants.map((v) => ({ value: v.id, label: v.name }))}
              value={mapVariant}
              onChange={(event) => {
                setMapVariant(event.target.value);
                void reloadMap({ variant: event.target.value });
              }}
            />
          ) : null}
        </div>
        {mapError ? (
          <p role="alert" className="text-base font-medium text-danger">
            {mapError}
          </p>
        ) : null}
        <p className="text-sm text-muted-foreground">
          Tocá un tramo para ver de dónde sale el precio.
        </p>
        <PriceWeekMap days={map.days} hours={map.hours} />
      </section>

      <section className="flex flex-col gap-3" aria-label="Reglas de precio">
        <h2 className="text-lg font-semibold">Reglas</h2>
        <p className="text-base text-muted-foreground">
          Se usa la primera de la lista que coincide; si ninguna coincide, el precio base (
          {formatMoney(basePrice)}).
        </p>
        <div>
          <Button
            onClick={() => {
              setError(undefined);
              setFieldErrors(undefined);
              setForm({ ...EMPTY_RULE });
            }}
          >
            <icons.Plus className="size-5" aria-hidden /> Nueva regla
          </Button>
        </div>
        {error && !form && !archiving ? (
          <p role="alert" className="text-base font-medium text-danger">
            {error}
          </p>
        ) : null}
        {rules.length === 0 ? (
          <EmptyState
            title="Todavía no hay reglas"
            description="Sin reglas, siempre vale el precio base. Cargá una para cobrar distinto según el día, el horario o la fecha."
          />
        ) : (
          <ol className="flex flex-col gap-3">
            {rules.map((rule, index) => (
              <li key={rule.id}>
                <Card className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <CardTitle className="mr-auto break-words">{rule.name}</CardTitle>
                    <span className="text-lg font-semibold">{formatMoney(rule.price)}</span>
                  </div>
                  <CardText className="text-sm">{rule.summary}</CardText>
                  <div className="flex flex-wrap items-center gap-2">
                    <ReorderButtons
                      name={rule.name}
                      index={index}
                      count={rules.length}
                      disabled={pending}
                      onMove={(direction) =>
                        void run(() =>
                          reorderPriceRulesAction({
                            productId,
                            ids: moveItem(rules, index, direction).map((r) => r.id),
                          }),
                        )
                      }
                    />
                    <Button
                      variant="outline"
                      aria-label={`Editar ${rule.name}`}
                      onClick={() => {
                        setError(undefined);
                        setFieldErrors(undefined);
                        setForm({
                          id: rule.id,
                          name: rule.name,
                          locationId: rule.locationId ?? "",
                          productVariantId: rule.productVariantId ?? "",
                          weekdays: rule.weekdays,
                          timeFrom: rule.timeFrom ?? "",
                          timeTo: rule.timeTo ?? "",
                          dateFrom: rule.dateFrom ?? "",
                          dateTo: rule.dateTo ?? "",
                          holidayMode: rule.holidayMode,
                          price: rule.price,
                        });
                      }}
                    >
                      Editar
                    </Button>
                    <Button
                      variant="ghost"
                      aria-label={`Archivar ${rule.name}`}
                      onClick={() => {
                        setError(undefined);
                        setArchiving(rule);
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
      </section>

      <BottomSheet
        open={form !== null}
        onOpenChange={(open) => !open && !pending && setForm(null)}
        title={form?.id ? "Editar regla" : "Nueva regla"}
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
              hint="Lo ve el cliente en la web: por ejemplo, «Lunes a jueves»."
              onChange={(event) => set({ name: event.target.value })}
            />
            {manyLocations ? (
              <Select
                id={`${uid}-location`}
                label="Sede"
                placeholder="Todas las sedes"
                options={locations.map((l) => ({ value: l.id, label: l.name }))}
                value={form.locationId}
                onChange={(event) => set({ locationId: event.target.value })}
              />
            ) : null}
            {variants.length > 0 ? (
              <Select
                id={`${uid}-variant`}
                label={label.replace(/^./, (c) => c.toUpperCase())}
                placeholder="Todas"
                options={variants.map((v) => ({ value: v.id, label: v.name }))}
                value={form.productVariantId}
                onChange={(event) => set({ productVariantId: event.target.value })}
              />
            ) : null}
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
              hint="Desde la hora de inicio y hasta la de fin, sin incluirla."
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
              <p className="text-sm text-muted-foreground">
                Para programar un aumento, cargá una regla con fecha «desde» y ponela primera.
              </p>
            </FoldSection>
            <MoneyField
              id={`${uid}-price`}
              label="Precio"
              required
              value={form.price}
              error={fieldError("price")}
              hint="Con IVA incluido."
              onChange={(price) => set({ price })}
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
        open={archiving !== null}
        title={archiving ? `Archivar «${archiving.name}»` : "Archivar"}
        message="La regla deja de aplicarse. Queda en el historial. Lo que ya se vendió no cambia."
        confirmLabel="Archivar"
        pending={pending}
        onConfirm={() => {
          if (!archiving) return;
          void run(
            () => archivePriceRuleAction({ productId, id: archiving.id }),
            "Regla archivada",
          ).then((ok) => {
            if (ok) setArchiving(null);
          });
        }}
        onCancel={() => setArchiving(null)}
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
