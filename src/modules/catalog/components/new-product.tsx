"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import type { MediaItemView } from "@/core/web/media-view";
import {
  allowsVariants,
  MAX_VARIANTS,
  PRODUCT_TYPE_HINTS,
  PRODUCT_TYPE_LABELS,
  variantsLabel,
  type ProductType,
} from "@/core/catalog/products";
import {
  Button,
  Card,
  CardText,
  CardTitle,
  MoneyField,
  ReorderButtons,
  TextField,
  icons,
  moveItem,
  useToast,
} from "@/ui";
import { createProductAction } from "../actions/product-actions";
import {
  EMPTY_PRODUCT,
  ProductFields,
  productPayload,
  type CategoryOption,
  type ProductFormValue,
  type UnitOption,
} from "./product-fields";

interface VariantRow {
  key: number;
  name: string;
  price: string;
}

/**
 * "Nuevo producto" (paso CA2): primero el tipo, en tarjetas grandes; después un solo formulario con los
 * datos y las variantes. Todo se guarda junto, en una sola transacción.
 */
export function NewProductForm({
  types,
  categories,
  units,
  media,
}: {
  types: ProductType[];
  categories: CategoryOption[];
  units: UnitOption[];
  media: MediaItemView[] | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const uid = React.useId();
  const [idempotencyKey] = React.useState(() => crypto.randomUUID());
  const [type, setType] = React.useState<ProductType | null>(null);
  const [value, setValue] = React.useState<ProductFormValue>(EMPTY_PRODUCT);
  const [variants, setVariants] = React.useState<VariantRow[]>([]);
  const [nextKey, setNextKey] = React.useState(1);
  const [errors, setErrors] = React.useState<Record<string, string[] | undefined>>();
  const [message, setMessage] = React.useState<string>();
  const [pending, setPending] = React.useState(false);

  if (!type) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-base text-muted-foreground">¿Qué vas a cargar?</p>
        <ul className="grid gap-3 sm:grid-cols-2">
          {types.map((option) => (
            <li key={option}>
              <button type="button" className="w-full text-left" onClick={() => setType(option)}>
                <Card className="flex min-h-24 flex-col gap-1 hover:bg-muted">
                  <CardTitle>{PRODUCT_TYPE_LABELS[option]}</CardTitle>
                  <CardText>{PRODUCT_TYPE_HINTS[option]}</CardText>
                </Card>
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const label = variantsLabel(type);
  const setVariant = (key: number, patch: Partial<VariantRow>) =>
    setVariants((rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  async function save() {
    if (!type || pending) return;
    setPending(true);
    setErrors(undefined);
    setMessage(undefined);
    const result = await createProductAction(
      {
        product: {
          type,
          ...productPayload(value),
          variants: variants.map((row) => ({ name: row.name, price: row.price })),
        },
      },
      { idempotencyKey },
    );
    setPending(false);
    if (!result.ok) {
      setErrors(result.fieldErrors);
      setMessage(result.fieldErrors ? "Revisá los datos marcados." : result.message);
      return;
    }
    toast.show("Producto cargado", "success");
    router.push(`/admin/catalogo/${result.data.id}`);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-base">
          Tipo: <strong>{PRODUCT_TYPE_LABELS[type]}</strong>
        </p>
        <Button variant="ghost" onClick={() => setType(null)} disabled={pending}>
          Cambiar el tipo
        </Button>
      </div>
      <ProductFields
        id={`${uid}-product`}
        value={value}
        onChange={(patch) => setValue((current) => ({ ...current, ...patch }))}
        categories={categories}
        units={units}
        media={media}
        errors={errors}
      />

      {allowsVariants(type) ? (
        <fieldset className="flex flex-col gap-3">
          <legend className="text-base font-semibold">{label.plural}</legend>
          <p className="text-base text-muted-foreground">
            {type === "event_package"
              ? "Por ejemplo, sala abierta o sala cerrada. Opcional."
              : "Por ejemplo, talles o sabores. Opcional."}
          </p>
          <ol className="flex flex-col gap-3">
            {variants.map((row, index) => (
              <li key={row.key} className="flex flex-col gap-3 rounded-ui border border-border p-3">
                <TextField
                  id={`${uid}-variant-${row.key}-name`}
                  label={`Nombre de la ${label.singular} ${index + 1}`}
                  maxLength={60}
                  value={row.name}
                  onChange={(event) => setVariant(row.key, { name: event.target.value })}
                />
                <MoneyField
                  id={`${uid}-variant-${row.key}-price`}
                  label={`Precio de la ${label.singular} ${index + 1}`}
                  value={row.price}
                  hint="Vacío = mismo precio que el producto."
                  placeholder=""
                  onChange={(price) => setVariant(row.key, { price })}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <ReorderButtons
                    name={`la ${label.singular} ${index + 1}`}
                    index={index}
                    count={variants.length}
                    onMove={(direction) => setVariants(moveItem(variants, index, direction))}
                  />
                  <Button
                    variant="outline"
                    aria-label={`Quitar la ${label.singular} ${index + 1}`}
                    onClick={() => setVariants(variants.filter((v) => v.key !== row.key))}
                  >
                    Quitar
                  </Button>
                </div>
              </li>
            ))}
          </ol>
          <div>
            <Button
              variant="secondary"
              disabled={variants.length >= MAX_VARIANTS}
              onClick={() => {
                setVariants([...variants, { key: nextKey, name: "", price: "" }]);
                setNextKey(nextKey + 1);
              }}
            >
              <icons.Plus className="size-5" aria-hidden /> Agregar {label.singular}
            </Button>
          </div>
        </fieldset>
      ) : null}

      {message ? (
        <p role="alert" className="text-base font-medium text-danger">
          {message}
        </p>
      ) : null}
      <div>
        <Button size="large" disabled={pending} onClick={() => void save()}>
          Guardar
        </Button>
      </div>
    </div>
  );
}
