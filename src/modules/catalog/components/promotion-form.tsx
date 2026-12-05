"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import type { MediaItemView } from "@/core/web/media-view";
import {
  PROMOTION_TYPES,
  PROMOTION_TYPE_HINTS,
  PROMOTION_TYPE_LABELS,
  promotionLabel,
  type PromotionType,
} from "@/core/catalog/promotions";
import { HOLIDAY_MODES, HOLIDAY_MODE_LABELS, type HolidayMode } from "@/core/pricing/window";
import {
  Button,
  Card,
  CardText,
  CardTitle,
  ConfirmDialog,
  DateField,
  FoldSection,
  LookupSelect,
  MediaField,
  MoneyField,
  Select,
  StatusBadge,
  SwitchField,
  TextField,
  TimeRangeField,
  WeekdayPicker,
  icons,
  useToast,
} from "@/ui";
import {
  addCategoryToPromotionAction,
  archivePromotionAction,
  createPromotionAction,
  setPromotionActiveAction,
  setPromotionProductsAction,
  updatePromotionAction,
} from "../actions/promotion-actions";

export interface PromotionFormValue {
  name: string;
  type: PromotionType;
  buyQuantity: string;
  payQuantity: string;
  percent: string;
  amount: string;
  minQuantity: string;
  weekdays: string;
  timeFrom: string;
  timeTo: string;
  dateFrom: string;
  dateTo: string;
  holidayMode: HolidayMode;
  saleStartsAt: string;
  saleEndsAt: string;
  channelWeb: boolean;
  channelPos: boolean;
  locationId: string;
  combinable: boolean;
  showOnWeb: boolean;
  publicDescription: string;
  imageMediaId: string | null;
}

export const EMPTY_PROMOTION: PromotionFormValue = {
  name: "",
  type: "n_for_m",
  buyQuantity: "2",
  payQuantity: "1",
  percent: "",
  amount: "",
  minQuantity: "",
  weekdays: "1234567",
  timeFrom: "",
  timeTo: "",
  dateFrom: "",
  dateTo: "",
  holidayMode: "as_weekday",
  saleStartsAt: "",
  saleEndsAt: "",
  channelWeb: true,
  channelPos: true,
  locationId: "",
  combinable: false,
  showOnWeb: false,
  publicDescription: "",
  imageMediaId: null,
};

type Result = { ok: true } | { ok: false; message: string; fieldErrors?: Record<string, string[]> };

const toInt = (text: string) => (text.trim() === "" ? null : Number.parseInt(text, 10));

/** Lo que se manda a la acción: cada tipo lleva solo sus valores (el servidor vuelve a validar). */
function payload(value: PromotionFormValue) {
  const nForM = value.type === "n_for_m";
  return {
    name: value.name,
    type: value.type,
    buyQuantity: nForM ? toInt(value.buyQuantity) : null,
    payQuantity: nForM ? toInt(value.payQuantity) : null,
    percent: value.type === "percent" ? value.percent.replace(",", ".") : "",
    amount: value.type === "amount" || value.type === "fixed_price" ? value.amount : "",
    minQuantity: nForM ? null : toInt(value.minQuantity),
    weekdays: value.weekdays,
    timeFrom: value.timeFrom,
    timeTo: value.timeTo,
    dateFrom: value.dateFrom,
    dateTo: value.dateTo,
    holidayMode: value.holidayMode,
    saleStartsAt: value.saleStartsAt,
    saleEndsAt: value.saleEndsAt,
    channelWeb: value.channelWeb,
    channelPos: value.channelPos,
    locationId: value.locationId || null,
    combinable: value.combinable,
    showOnWeb: value.showOnWeb,
    publicDescription: value.publicDescription,
    imageMediaId: value.imageMediaId,
  };
}

function firstError(result: Extract<Result, { ok: false }>) {
  return (
    (result.fieldErrors ? Object.values(result.fieldErrors)[0]?.[0] : undefined) ?? result.message
  );
}

/** Los productos de la promoción: elegir uno por uno, quitar y (guardada) sumar los de una categoría. */
function ProductsBlock({
  id,
  items,
  onAdd,
  onRemove,
  categories,
  onAddCategory,
  pending,
}: {
  id: string;
  items: { id: string; name: string; archived?: boolean }[];
  onAdd: (item: { id: string; name: string }) => void;
  onRemove: (productId: string) => void;
  categories: { id: string; label: string }[];
  /** Solo en una promoción guardada. */
  onAddCategory?: (categoryId: string) => void;
  pending: boolean;
}) {
  const [category, setCategory] = React.useState("");
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="text-lg font-semibold">En qué productos</legend>
      <p className="text-base text-muted-foreground">Vale para todas sus variantes.</p>
      {items.length === 0 ? (
        <p className="text-base text-muted-foreground">Todavía no elegiste ninguno.</p>
      ) : (
        <ul className="flex flex-col gap-2" aria-label="Productos de la promoción">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-2 rounded-ui border border-border p-2 pl-3"
            >
              <span className="min-w-0 break-words text-base">
                {item.name}
                {item.archived ? (
                  <StatusBadge tone="danger" className="ml-2">
                    Ya no se vende
                  </StatusBadge>
                ) : null}
              </span>
              <Button
                variant="ghost"
                disabled={pending}
                aria-label={`Quitar ${item.name}`}
                onClick={() => onRemove(item.id)}
              >
                Quitar
              </Button>
            </li>
          ))}
        </ul>
      )}
      <LookupSelect
        id={`${id}-product`}
        label="Agregar un producto"
        lookupKey="products"
        excludeIds={items.map((item) => item.id)}
        value={null}
        disabled={pending}
        placeholder="Buscá un producto"
        onChange={(productId, item) => {
          if (productId && item) onAdd({ id: productId, name: item.name });
        }}
      />
      {onAddCategory ? (
        <div className="flex flex-wrap items-end gap-2">
          <Select
            id={`${id}-category`}
            label="Agregar todos los de una categoría"
            placeholder="Elegí una categoría"
            options={categories.map((c) => ({ value: c.id, label: c.label }))}
            value={category}
            className="min-w-0 flex-1"
            onChange={(event) => setCategory(event.target.value)}
          />
          <Button
            variant="outline"
            disabled={pending || !category}
            onClick={() => {
              onAddCategory(category);
              setCategory("");
            }}
          >
            Agregar
          </Button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Para sumar todos los de una categoría, guardá la promoción primero.
        </p>
      )}
    </fieldset>
  );
}

/**
 * Formulario de una promoción (paso CA5), en el orden del plan: **Qué descuento**, **En qué productos**,
 * **Cuándo vale** y **Cuándo se puede comprar**, más canales, sede, si se suma con otras y la web.
 */
export function PromotionForm({
  promotionId,
  initial,
  initialProducts,
  isActive,
  status,
  categories,
  locations,
  media,
  timeZone,
}: {
  /** Vacío: es nueva. */
  promotionId?: string;
  initial: PromotionFormValue;
  initialProducts: { id: string; name: string; archived?: boolean }[];
  isActive: boolean;
  /** Estado que se muestra ("Activa", "Programada"…), en una guardada. */
  status?: { label: string; tone: "success" | "info" | "warning" | "neutral"; expired: boolean };
  categories: { id: string; label: string }[];
  locations: { id: string; name: string }[];
  media: MediaItemView[] | null;
  timeZone: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [idempotencyKey] = React.useState(() => crypto.randomUUID());
  const [value, setValue] = React.useState(initial);
  const [items, setItems] = React.useState(initialProducts);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const [archiving, setArchiving] = React.useState(false);
  const set = (patch: Partial<PromotionFormValue>) => setValue((v) => ({ ...v, ...patch }));
  const saved = Boolean(promotionId);

  // Guardada, los productos se cambian al momento y vienen del servidor; nueva, se juntan acá.
  const products = promotionId ? initialProducts : items;

  async function run(task: () => Promise<Result>, done: string, after?: () => void) {
    if (pending) return false;
    setPending(true);
    setError(undefined);
    const result = await task();
    setPending(false);
    if (!result.ok) {
      setError(firstError(result));
      return false;
    }
    toast.show(done, "success");
    after?.();
    router.refresh();
    return true;
  }

  async function create(active: boolean) {
    if (pending) return;
    setPending(true);
    setError(undefined);
    const result = await createPromotionAction(
      { promotion: payload(value), productIds: products.map((i) => i.id), isActive: active },
      { idempotencyKey },
    );
    setPending(false);
    if (!result.ok) {
      setError(firstError(result));
      return;
    }
    toast.show(active ? "Promoción activada" : "Promoción guardada en pausa", "success");
    router.push(`/admin/catalogo/promociones/${result.data.id}`);
  }

  const changeProducts = (next: { id: string; name: string }[]) => {
    if (!promotionId) {
      setItems(next);
      return;
    }
    void run(
      () => setPromotionProductsAction({ id: promotionId, productIds: next.map((i) => i.id) }),
      "Productos guardados",
    );
  };

  const preview = (() => {
    try {
      return promotionLabel({
        type: value.type,
        buyQuantity: toInt(value.buyQuantity),
        payQuantity: toInt(value.payQuantity),
        percent: value.percent.replace(",", ".") || "0",
        amount: value.amount || "0",
      });
    } catch {
      return "";
    }
  })();

  return (
    <div className="flex flex-col gap-6">
      {saved && status ? (
        <Card className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="mr-auto">Estado</CardTitle>
            <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
          </div>
          <div className="flex flex-wrap gap-2">
            {isActive ? (
              <Button
                variant="outline"
                disabled={pending}
                onClick={() =>
                  void run(
                    () => setPromotionActiveAction({ id: promotionId!, active: false }),
                    "Promoción en pausa",
                  )
                }
              >
                Pausar
              </Button>
            ) : (
              <Button
                disabled={pending}
                onClick={() =>
                  void run(
                    () => setPromotionActiveAction({ id: promotionId!, active: true }),
                    "Promoción activada",
                  )
                }
              >
                Activar
              </Button>
            )}
            {status.expired ? (
              <Button variant="ghost" disabled={pending} onClick={() => setArchiving(true)}>
                Archivar
              </Button>
            ) : null}
          </div>
        </Card>
      ) : null}

      <TextField
        id={`${uid}-name`}
        label="Nombre"
        maxLength={80}
        required
        value={value.name}
        hint="Se ve en la web y en el detalle de la compra."
        onChange={(event) => set({ name: event.target.value })}
      />

      <fieldset className="flex flex-col gap-3">
        <legend className="text-lg font-semibold">Qué descuento</legend>
        <ul className="grid gap-2 sm:grid-cols-2">
          {PROMOTION_TYPES.map((type) => (
            <li key={type}>
              <button
                type="button"
                aria-pressed={value.type === type}
                className="w-full text-left"
                onClick={() => set({ type })}
              >
                <Card
                  className={
                    value.type === type
                      ? "flex flex-col gap-1 border-2 border-brand"
                      : "flex flex-col gap-1 hover:bg-muted"
                  }
                >
                  <CardTitle>{PROMOTION_TYPE_LABELS[type]}</CardTitle>
                  <CardText className="text-sm">{PROMOTION_TYPE_HINTS[type]}</CardText>
                </Card>
              </button>
            </li>
          ))}
        </ul>
        {value.type === "n_for_m" ? (
          <div className="grid grid-cols-2 gap-3">
            <TextField
              id={`${uid}-buy`}
              label="Lleva"
              inputMode="numeric"
              value={value.buyQuantity}
              onChange={(event) => set({ buyQuantity: event.target.value })}
            />
            <TextField
              id={`${uid}-pay`}
              label="Paga"
              inputMode="numeric"
              value={value.payQuantity}
              onChange={(event) => set({ payQuantity: event.target.value })}
            />
          </div>
        ) : value.type === "percent" ? (
          <TextField
            id={`${uid}-percent`}
            label="Porcentaje"
            inputMode="decimal"
            value={value.percent}
            hint="Por ejemplo, 20 para un 20 % menos."
            onChange={(event) => set({ percent: event.target.value })}
          />
        ) : (
          <MoneyField
            id={`${uid}-amount`}
            label={
              value.type === "amount"
                ? "Monto de descuento por unidad"
                : "Precio especial por unidad"
            }
            value={value.amount}
            hint="Con IVA incluido."
            onChange={(amount) => set({ amount })}
          />
        )}
        {preview ? (
          <p className="text-base">
            Se ve como: <strong className="text-lg">{preview}</strong>
          </p>
        ) : null}
        {value.type !== "n_for_m" ? (
          <FoldSection title="Cantidad mínima" defaultOpen={Boolean(value.minQuantity)}>
            <TextField
              id={`${uid}-min`}
              label="Mínimo de unidades"
              inputMode="numeric"
              value={value.minQuantity}
              hint="Opcional, de 2 a 500. Con menos unidades, la promoción no aplica."
              onChange={(event) => set({ minQuantity: event.target.value })}
            />
          </FoldSection>
        ) : null}
      </fieldset>

      <ProductsBlock
        id={`${uid}-products`}
        items={products}
        pending={pending}
        categories={categories}
        onAdd={(item) => changeProducts([...products, item])}
        onRemove={(productId) => changeProducts(products.filter((i) => i.id !== productId))}
        onAddCategory={
          promotionId
            ? (categoryId) =>
                void run(
                  () => addCategoryToPromotionAction({ id: promotionId, categoryId }),
                  "Productos agregados",
                )
            : undefined
        }
      />

      <fieldset className="flex flex-col gap-3">
        <legend className="text-lg font-semibold">Cuándo vale</legend>
        <p className="text-base text-muted-foreground">
          Se mira el día y la hora en que se usa, no cuándo se compra.
        </p>
        <WeekdayPicker
          id={`${uid}-days`}
          value={value.weekdays}
          onChange={(weekdays) => set({ weekdays })}
        />
        <Select
          id={`${uid}-holidays`}
          label="Feriados"
          options={HOLIDAY_MODES.map((mode) => ({ value: mode, label: HOLIDAY_MODE_LABELS[mode] }))}
          value={value.holidayMode}
          onChange={(event) => set({ holidayMode: event.target.value as HolidayMode })}
        />
        <TimeRangeField
          id={`${uid}-time`}
          label="Horario"
          allDay
          from={value.timeFrom}
          to={value.timeTo}
          onChange={(timeFrom, timeTo) => set({ timeFrom, timeTo })}
        />
        <div className="grid grid-cols-2 gap-3">
          <DateField
            id={`${uid}-use-from`}
            label="Visitas desde"
            value={value.dateFrom}
            onChange={(event) => set({ dateFrom: event.target.value })}
          />
          <DateField
            id={`${uid}-use-to`}
            label="Visitas hasta"
            value={value.dateTo}
            onChange={(event) => set({ dateTo: event.target.value })}
          />
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="text-lg font-semibold">Cuándo se puede comprar</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            id={`${uid}-sale-from`}
            label="Desde"
            type="datetime-local"
            value={value.saleStartsAt}
            hint={`Opcional. Hora del negocio (${timeZone}).`}
            onChange={(event) => set({ saleStartsAt: event.target.value })}
          />
          <TextField
            id={`${uid}-sale-to`}
            label="Hasta"
            type="datetime-local"
            value={value.saleEndsAt}
            hint="Opcional. Vacío: no termina sola."
            onChange={(event) => set({ saleEndsAt: event.target.value })}
          />
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="text-lg font-semibold">Canales y combinación</legend>
        <SwitchField
          id={`${uid}-web`}
          label="Vale en la web"
          checked={value.channelWeb}
          onCheckedChange={(channelWeb) => set({ channelWeb })}
        />
        <SwitchField
          id={`${uid}-pos`}
          label="Vale en el local"
          checked={value.channelPos}
          onCheckedChange={(channelPos) => set({ channelPos })}
        />
        {locations.length > 1 ? (
          <Select
            id={`${uid}-location`}
            label="Sede"
            placeholder="Todas las sedes"
            options={locations.map((l) => ({ value: l.id, label: l.name }))}
            value={value.locationId}
            onChange={(event) => set({ locationId: event.target.value })}
          />
        ) : null}
        <SwitchField
          id={`${uid}-combinable`}
          label="Se puede sumar con otras"
          hint="Apagado: si otra promoción de más arriba ya tomó una unidad, esta no la toma."
          checked={value.combinable}
          onCheckedChange={(combinable) => set({ combinable })}
        />
      </fieldset>

      <FoldSection title="En la web" defaultOpen={value.showOnWeb}>
        <SwitchField
          id={`${uid}-show`}
          label="Mostrar en la web"
          hint="Aparece en el bloque «Promociones» de las páginas, mientras esté activa."
          checked={value.showOnWeb}
          onCheckedChange={(showOnWeb) => set({ showOnWeb })}
        />
        <TextField
          id={`${uid}-description`}
          label="Descripción"
          maxLength={200}
          value={value.publicDescription}
          onChange={(event) => set({ publicDescription: event.target.value })}
        />
        {media ? (
          <MediaField
            id={`${uid}-image`}
            label="Imagen"
            kind="image"
            value={value.imageMediaId}
            items={media}
            onChange={(imageMediaId) => set({ imageMediaId })}
          />
        ) : null}
      </FoldSection>

      {error && !archiving ? (
        <p role="alert" className="text-base font-medium text-danger">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {saved ? (
          <Button
            size="large"
            disabled={pending}
            onClick={() =>
              void run(
                () => updatePromotionAction({ id: promotionId!, promotion: payload(value) }),
                "Promoción guardada",
              )
            }
          >
            Guardar
          </Button>
        ) : (
          <>
            <Button size="large" disabled={pending} onClick={() => void create(true)}>
              <icons.Check className="size-5" aria-hidden /> Guardar y activar
            </Button>
            <Button
              size="large"
              variant="outline"
              disabled={pending}
              onClick={() => void create(false)}
            >
              Guardar en pausa
            </Button>
          </>
        )}
      </div>

      <ConfirmDialog
        open={archiving}
        title="Archivar la promoción"
        message="Está vencida: deja de aparecer en la lista. Queda en la auditoría."
        confirmLabel="Archivar"
        pending={pending}
        onConfirm={() =>
          void run(
            () => archivePromotionAction({ id: promotionId! }),
            "Promoción archivada",
            () => router.push("/admin/catalogo/promociones"),
          )
        }
        onCancel={() => setArchiving(false)}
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
