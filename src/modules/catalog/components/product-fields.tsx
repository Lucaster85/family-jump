"use client";

import type { MediaItemView } from "@/core/web/media-view";
import {
  DESCRIPTION_MAX,
  PRODUCT_NAME_MAX,
  SHORT_DESCRIPTION_MAX,
  VAT_RATE_LABELS,
  VAT_RATES,
  type VatRate,
} from "@/core/catalog/products";
import {
  FoldSection,
  MediaField,
  MoneyField,
  RichTextField,
  Select,
  SwitchField,
  TextField,
} from "@/ui";

/** Una categoría para elegir: "Salto" o "Salto › Entradas", con su unidad por defecto. */
export interface CategoryOption {
  id: string;
  label: string;
  defaultBusinessUnitId: string | null;
}

export interface UnitOption {
  id: string;
  name: string;
}

export interface ProductFormValue {
  name: string;
  categoryId: string;
  businessUnitId: string;
  basePrice: string;
  vatRate: VatRate;
  sku: string;
  shortDescription: string;
  description: string;
  imageMediaId: string | null;
  sellWeb: boolean;
  sellPos: boolean;
}

export const EMPTY_PRODUCT: ProductFormValue = {
  name: "",
  categoryId: "",
  businessUnitId: "",
  basePrice: "",
  vatRate: "21",
  sku: "",
  shortDescription: "",
  description: "",
  imageMediaId: null,
  sellWeb: false,
  sellPos: true,
};

/** Lo que se le manda a la acción (el servidor vuelve a validar todo). */
export function productPayload(value: ProductFormValue) {
  return {
    name: value.name,
    categoryId: value.categoryId,
    businessUnitId: value.businessUnitId,
    basePrice: value.basePrice,
    vatRate: value.vatRate,
    sku: value.sku,
    shortDescription: value.shortDescription,
    description: value.description,
    imageMediaId: value.imageMediaId,
    sellWeb: value.sellWeb,
    sellPos: value.sellPos,
  };
}

/**
 * Los datos de un producto (todo menos el tipo y las variantes): el mismo formulario en "Nuevo producto" y
 * en la pestaña Datos. Al elegir la categoría se completa su unidad de negocio (editable).
 */
export function ProductFields({
  id,
  value,
  onChange,
  categories,
  units,
  media,
  errors,
}: {
  id: string;
  value: ProductFormValue;
  onChange: (patch: Partial<ProductFormValue>) => void;
  categories: CategoryOption[];
  units: UnitOption[];
  /** Fotos de la biblioteca; `null` si el módulo de la web está apagado (sin imagen). */
  media: MediaItemView[] | null;
  errors?: Record<string, string[] | undefined>;
}) {
  const error = (name: string) => errors?.[`product.${name}`]?.[0];
  return (
    <div className="flex flex-col gap-3">
      <TextField
        id={`${id}-name`}
        label="Nombre"
        maxLength={PRODUCT_NAME_MAX}
        required
        value={value.name}
        error={error("name")}
        onChange={(event) => onChange({ name: event.target.value })}
      />
      <Select
        id={`${id}-category`}
        label="Categoría"
        required
        placeholder="Elegí una categoría"
        options={categories.map((category) => ({ value: category.id, label: category.label }))}
        value={value.categoryId}
        error={error("categoryId")}
        hint={categories.length === 0 ? "Primero cargá una categoría en Categorías." : undefined}
        onChange={(event) => {
          const category = categories.find((c) => c.id === event.target.value);
          onChange({
            categoryId: event.target.value,
            ...(category?.defaultBusinessUnitId
              ? { businessUnitId: category.defaultBusinessUnitId }
              : {}),
          });
        }}
      />
      <Select
        id={`${id}-unit`}
        label="Unidad de negocio"
        required
        placeholder="Elegí una unidad"
        options={units.map((unit) => ({ value: unit.id, label: unit.name }))}
        value={value.businessUnitId}
        error={error("businessUnitId")}
        hint="Se completa con la de la categoría; la podés cambiar."
        onChange={(event) => onChange({ businessUnitId: event.target.value })}
      />
      <MoneyField
        id={`${id}-price`}
        label="Precio"
        required
        value={value.basePrice}
        error={error("basePrice")}
        hint="Con IVA incluido: es el precio final."
        onChange={(basePrice) => onChange({ basePrice })}
      />
      <SwitchField
        id={`${id}-web`}
        label="Se vende en la web"
        checked={value.sellWeb}
        onCheckedChange={(sellWeb) => onChange({ sellWeb })}
      />
      <SwitchField
        id={`${id}-pos`}
        label="Se vende en el local"
        checked={value.sellPos}
        onCheckedChange={(sellPos) => onChange({ sellPos })}
      />
      <FoldSection title="IVA y código interno">
        <Select
          id={`${id}-vat`}
          label="IVA"
          options={VAT_RATES.map((rate) => ({ value: rate, label: VAT_RATE_LABELS[rate] }))}
          value={value.vatRate}
          hint="El que corresponde a casi todo es 21 %. Si tenés dudas, consultá a tu contador."
          onChange={(event) => onChange({ vatRate: event.target.value as VatRate })}
        />
        <TextField
          id={`${id}-sku`}
          label="Código interno"
          maxLength={40}
          value={value.sku}
          error={error("sku")}
          hint="Opcional. Letras, números, guiones o puntos."
          onChange={(event) => onChange({ sku: event.target.value })}
        />
      </FoldSection>
      <FoldSection title={media ? "Descripción e imagen" : "Descripción"}>
        <TextField
          id={`${id}-short`}
          label="Descripción corta"
          maxLength={SHORT_DESCRIPTION_MAX}
          value={value.shortDescription}
          error={error("shortDescription")}
          hint="Una línea para las tarjetas de la web."
          onChange={(event) => onChange({ shortDescription: event.target.value })}
        />
        <RichTextField
          id={`${id}-description`}
          label="Descripción"
          maxLength={DESCRIPTION_MAX}
          value={value.description}
          error={error("description")}
          hint="Qué incluye y qué no."
          onChange={(description) => onChange({ description })}
        />
        {media ? (
          <MediaField
            id={`${id}-image`}
            label="Imagen"
            kind="image"
            value={value.imageMediaId}
            items={media}
            onChange={(imageMediaId) => onChange({ imageMediaId })}
            hint="Opcional. Se elige de la biblioteca de medios."
          />
        ) : null}
      </FoldSection>
    </div>
  );
}
