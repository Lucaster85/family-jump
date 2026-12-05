"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import type { MediaItemView } from "@/core/web/media-view";
import { formatMoney } from "@/core/money";
import { allowsVariants, variantsLabel, type ProductType } from "@/core/catalog/products";
import { isBundleType } from "@/core/catalog/bundles";
import {
  BottomSheet,
  Button,
  Card,
  CardList,
  CardText,
  CardTitle,
  ConfirmDialog,
  EmptyState,
  MoneyField,
  ReorderButtons,
  StatusBadge,
  SwitchField,
  Tabs,
  TextField,
  icons,
  moveItem,
  useToast,
} from "@/ui";
import {
  archiveProductAction,
  archiveVariantAction,
  reorderVariantsAction,
  restoreProductAction,
  saveVariantAction,
  setVariantActiveAction,
  updateProductAction,
} from "../actions/product-actions";
import {
  ProductFields,
  productPayload,
  type CategoryOption,
  type ProductFormValue,
  type UnitOption,
} from "./product-fields";
import { BundleContent, type BundleGroupView } from "./bundle-content";
import { PriceRules, type PriceRuleView, type WeekMapView } from "./price-rules";
import { JumpConfigTab, type JumpConfigView } from "@/modules/bookings/components/jump-config";

export interface VariantView {
  id: string;
  name: string;
  price: string | null;
  isActive: boolean;
}

export interface PriceHistoryView {
  id: string;
  whenText: string;
  summary: string;
  price: string | null;
  by: string;
}

type Result = { ok: true } | { ok: false; message: string; fieldErrors?: Record<string, string[]> };

/** Ficha de un producto (paso CA2): pestañas Datos, Variantes (o Modalidades) e Historial. */
export function ProductDetail({
  id,
  type,
  archived,
  value,
  variants,
  history,
  categories,
  units,
  media,
  bundle,
  pricing,
  jump,
}: {
  id: string;
  type: ProductType;
  archived: boolean;
  /** Combos y paquetes: su contenido (CA3). */
  bundle?: {
    groups: BundleGroupView[];
    variantsByProduct: Record<string, { id: string; name: string }[]>;
    optionCodes: string[];
  };
  /** Saltos con el módulo de reservas: su configuración (etapa 4, RS1). */
  jump?: { config: JumpConfigView | null; defaultArrivalMinutes: number; consentsEnabled: boolean };
  /** Reglas de precio y mapa de la semana (CA4). */
  pricing?: {
    rules: PriceRuleView[];
    locations: { id: string; name: string }[];
    map: WeekMapView;
    today: string;
  };
  value: ProductFormValue;
  variants: VariantView[];
  history: PriceHistoryView[];
  categories: CategoryOption[];
  units: UnitOption[];
  media: MediaItemView[] | null;
}) {
  const label = variantsLabel(type);
  const items = [
    {
      value: "data",
      label: "Datos",
      content: (
        <DataTab
          key={JSON.stringify([archived, value])}
          id={id}
          archived={archived}
          value={value}
          categories={categories}
          units={units}
          media={media}
        />
      ),
    },
    ...(allowsVariants(type)
      ? [
          {
            value: "variants",
            label: label.plural,
            content: (
              <VariantsTab
                productId={id}
                type={type}
                archived={archived}
                basePrice={value.basePrice}
                variants={variants}
              />
            ),
          },
        ]
      : []),
    ...(isBundleType(type) && bundle && !archived
      ? [
          {
            value: "content",
            label: "Contenido",
            content: (
              <BundleContent
                productId={id}
                type={type}
                groups={bundle.groups}
                variantsByProduct={bundle.variantsByProduct}
                optionCodes={bundle.optionCodes}
              />
            ),
          },
        ]
      : []),
    ...(jump && !archived
      ? [
          {
            value: "jump",
            label: "Salto",
            content: (
              <JumpConfigTab
                key={JSON.stringify(jump.config)}
                productId={id}
                config={jump.config}
                defaultArrivalMinutes={jump.defaultArrivalMinutes}
                consentsEnabled={jump.consentsEnabled}
              />
            ),
          },
        ]
      : []),
    ...(pricing && !archived
      ? [
          {
            value: "prices",
            label: "Precios",
            content: (
              <PriceRules
                productId={id}
                basePrice={value.basePrice}
                variants={variants.map((v) => ({ id: v.id, name: v.name }))}
                variantsLabel={label.singular}
                locations={pricing.locations}
                rules={pricing.rules}
                initialMap={pricing.map}
                today={pricing.today}
              />
            ),
          },
        ]
      : []),
    { value: "history", label: "Historial", content: <HistoryTab history={history} /> },
  ];
  return <Tabs items={items} />;
}

function useRun() {
  const router = useRouter();
  const toast = useToast();
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[] | undefined>>();
  async function run(task: () => Promise<Result>, done?: string): Promise<boolean> {
    if (pending) return false;
    setPending(true);
    setError(undefined);
    setFieldErrors(undefined);
    const result = await task();
    setPending(false);
    if (!result.ok) {
      setFieldErrors(result.fieldErrors);
      setError(result.fieldErrors ? "Revisá los datos marcados." : result.message);
      return false;
    }
    if (done) toast.show(done, "success");
    router.refresh();
    return true;
  }
  return { run, pending, error, setError, fieldErrors };
}

function Alert({ message }: { message?: string }) {
  return message ? (
    <p role="alert" className="text-base font-medium text-danger">
      {message}
    </p>
  ) : null;
}

function DataTab({
  id,
  archived,
  value,
  categories,
  units,
  media,
}: {
  id: string;
  archived: boolean;
  value: ProductFormValue;
  categories: CategoryOption[];
  units: UnitOption[];
  media: MediaItemView[] | null;
}) {
  const uid = React.useId();
  const { run, pending, error, fieldErrors } = useRun();
  const [form, setForm] = React.useState(value);
  const [archiving, setArchiving] = React.useState(false);

  if (archived) {
    return (
      <div className="flex flex-col gap-3">
        <Card className="flex flex-col gap-2">
          <CardText>
            Está <strong>archivado</strong>: no se vende ni aparece en la web. Lo que ya se vendió
            no cambia.
          </CardText>
          <div>
            <Button
              disabled={pending}
              onClick={() => void run(() => restoreProductAction({ id }), "Producto restaurado")}
            >
              Restaurar
            </Button>
          </div>
        </Card>
        <Alert message={error} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <ProductFields
        id={`${uid}-data`}
        value={form}
        onChange={(patch) => setForm((current) => ({ ...current, ...patch }))}
        categories={categories}
        units={units}
        media={media}
        errors={fieldErrors}
      />
      <Alert message={archiving ? undefined : error} />
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={pending}
          onClick={() =>
            void run(
              () => updateProductAction({ id, product: productPayload(form) }),
              "Datos guardados",
            )
          }
        >
          Guardar
        </Button>
        <Button variant="ghost" disabled={pending} onClick={() => setArchiving(true)}>
          Archivar
        </Button>
      </div>
      <ConfirmDialog
        open={archiving}
        title="Archivar el producto"
        message="Deja de venderse y de aparecer en la web. Lo que ya se vendió no cambia. Lo podés restaurar."
        confirmLabel="Archivar"
        pending={pending}
        onConfirm={() => {
          void run(() => archiveProductAction({ id }), "Producto archivado").then((ok) => {
            if (ok) setArchiving(false);
          });
        }}
        onCancel={() => setArchiving(false)}
      >
        <Alert message={error} />
      </ConfirmDialog>
    </div>
  );
}

interface VariantForm {
  id?: string;
  name: string;
  price: string;
}

function VariantsTab({
  productId,
  type,
  archived,
  basePrice,
  variants,
}: {
  productId: string;
  type: ProductType;
  archived: boolean;
  basePrice: string;
  variants: VariantView[];
}) {
  const uid = React.useId();
  const label = variantsLabel(type);
  const { run, pending, error, setError } = useRun();
  const [form, setForm] = React.useState<VariantForm | null>(null);
  const [archiving, setArchiving] = React.useState<VariantView | null>(null);

  async function save() {
    if (!form) return;
    const ok = await run(
      () =>
        saveVariantAction({
          productId,
          id: form.id,
          variant: { name: form.name, price: form.price },
        }),
      "Guardado",
    );
    if (ok) setForm(null);
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-base text-muted-foreground">
        {type === "event_package"
          ? "Por ejemplo, sala abierta o sala cerrada."
          : "Por ejemplo, talles o sabores."}{" "}
        Sin precio propio, usan el del producto ({formatMoney(basePrice || "0")}).
      </p>
      {!archived ? (
        <div>
          <Button
            onClick={() => {
              setError(undefined);
              setForm({ name: "", price: "" });
            }}
          >
            <icons.Plus className="size-5" aria-hidden /> Agregar {label.singular}
          </Button>
        </div>
      ) : null}
      {!form && !archiving ? <Alert message={error} /> : null}
      {variants.length === 0 ? (
        <EmptyState title={`Todavía no hay ${label.plural.toLowerCase()}`} />
      ) : (
        <ol className="flex flex-col gap-3">
          {variants.map((variant, index) => (
            <li key={variant.id}>
              <Card className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="mr-auto break-words">{variant.name}</CardTitle>
                  {!variant.isActive ? <StatusBadge tone="warning">Apagada</StatusBadge> : null}
                </div>
                <CardText>
                  {variant.price === null
                    ? "Mismo precio que el producto"
                    : formatMoney(variant.price)}
                </CardText>
                {!archived ? (
                  <>
                    <SwitchField
                      id={`${uid}-active-${variant.id}`}
                      label="Se vende"
                      checked={variant.isActive}
                      disabled={pending}
                      onCheckedChange={(active) =>
                        void run(() =>
                          setVariantActiveAction({ productId, id: variant.id, active }),
                        )
                      }
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <ReorderButtons
                        name={variant.name}
                        index={index}
                        count={variants.length}
                        disabled={pending}
                        onMove={(direction) =>
                          void run(() =>
                            reorderVariantsAction({
                              productId,
                              ids: moveItem(variants, index, direction).map((v) => v.id),
                            }),
                          )
                        }
                      />
                      <Button
                        variant="outline"
                        aria-label={`Editar ${variant.name}`}
                        onClick={() => {
                          setError(undefined);
                          setForm({
                            id: variant.id,
                            name: variant.name,
                            price: variant.price ?? "",
                          });
                        }}
                      >
                        Editar
                      </Button>
                      <Button
                        variant="ghost"
                        aria-label={`Archivar ${variant.name}`}
                        onClick={() => {
                          setError(undefined);
                          setArchiving(variant);
                        }}
                      >
                        Archivar
                      </Button>
                    </div>
                  </>
                ) : null}
              </Card>
            </li>
          ))}
        </ol>
      )}
      <BottomSheet
        open={form !== null}
        onOpenChange={(open) => !open && !pending && setForm(null)}
        title={form?.id ? `Editar ${label.singular}` : `Nueva ${label.singular}`}
        footer={
          <Button disabled={pending} onClick={() => void save()}>
            Guardar
          </Button>
        }
      >
        {form ? (
          <div className="flex flex-col gap-3">
            <TextField
              id={`${uid}-variant-name`}
              label="Nombre"
              maxLength={60}
              required
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
            <MoneyField
              id={`${uid}-variant-price`}
              label="Precio"
              value={form.price}
              placeholder=""
              hint="Vacío = mismo precio que el producto. Con IVA incluido."
              onChange={(price) => setForm({ ...form, price })}
            />
            <Alert message={error} />
          </div>
        ) : null}
      </BottomSheet>
      <ConfirmDialog
        open={archiving !== null}
        title={archiving ? `Archivar «${archiving.name}»` : "Archivar"}
        message="Deja de aparecer al vender. Si solo se agotó, mejor apagala con «Se vende»."
        confirmLabel="Archivar"
        pending={pending}
        onConfirm={() => {
          if (!archiving) return;
          void run(() => archiveVariantAction({ productId, id: archiving.id }), "Archivada").then(
            (ok) => {
              if (ok) setArchiving(null);
            },
          );
        }}
        onCancel={() => setArchiving(null)}
      >
        <Alert message={error} />
      </ConfirmDialog>
    </div>
  );
}

function HistoryTab({ history }: { history: PriceHistoryView[] }) {
  return (
    <CardList
      items={history}
      getKey={(item) => item.id}
      empty={{ title: "Todavía no hay cambios de precio" }}
      renderItem={(item) => (
        <Card className="flex flex-col gap-1">
          <CardText>
            <strong>{item.summary}:</strong>{" "}
            {item.price === null ? "pasó a usar el precio del producto" : formatMoney(item.price)}
          </CardText>
          <CardText className="text-sm">
            {item.whenText} · {item.by}
          </CardText>
        </Card>
      )}
    />
  );
}
