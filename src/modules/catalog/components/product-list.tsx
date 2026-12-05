"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import type { MediaItemView } from "@/core/web/media-view";
import { formatMoney } from "@/core/money";
import { PRODUCT_TYPE_LABELS, type ProductType } from "@/core/catalog/products";
import { normalizeText } from "@/core/text";
import {
  Card,
  CardList,
  CardText,
  CardTitle,
  EmptyState,
  FilterSelect,
  ListFilters,
  MediaThumbnail,
  ReorderButtons,
  SearchBar,
  StatusBadge,
  moveItem,
} from "@/ui";
import { reorderProductsAction } from "../actions/product-actions";
import type { CategoryOption } from "./product-fields";

export interface ProductListItem {
  id: string;
  name: string;
  type: ProductType;
  sku: string | null;
  categoryId: string;
  imageMediaId: string | null;
  /** "1234.50": el precio base o, si alguna variante activa cuesta distinto, el menor. */
  price: string;
  priceFrom: boolean;
  sellWeb: boolean;
  sellPos: boolean;
  archived: boolean;
  /** Un salto sin su zona y sus horas no se puede reservar (etapa 4, RS1). */
  missingJumpConfig?: boolean;
}

/**
 * Productos (paso CA2): buscador por nombre o código, filtros (categoría, tipo, archivados) y las tarjetas
 * agrupadas por categoría, en el orden de la lista. Sin buscar ni filtrar, cada producto se ordena dentro
 * de su categoría.
 */
export function ProductList({
  items,
  categories,
  types,
  media,
}: {
  items: ProductListItem[];
  categories: CategoryOption[];
  types: ProductType[];
  media: MediaItemView[] | null;
}) {
  const router = useRouter();
  const uid = React.useId();
  const [query, setQuery] = React.useState("");
  const [category, setCategory] = React.useState("");
  const [type, setType] = React.useState("");
  const [state, setState] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string>();

  const text = normalizeText(query);
  const filtering = Boolean(text || category || type || state);
  const visible = items.filter(
    (item) =>
      item.archived === (state === "archived") &&
      (!category || item.categoryId === category) &&
      (!type || item.type === type) &&
      (!text ||
        normalizeText(item.name).includes(text) ||
        (item.sku !== null && normalizeText(item.sku).startsWith(text))),
  );
  const groups = categories
    .map((option) => ({
      category: option,
      products: visible.filter((item) => item.categoryId === option.id),
    }))
    .filter((group) => group.products.length > 0);
  // Un producto archivado puede haber quedado en una categoría que después se archivó.
  const known = new Set(categories.map((option) => option.id));
  const orphans = visible.filter((item) => !known.has(item.categoryId));
  if (orphans.length > 0)
    groups.push({
      category: { id: "-", label: "Categoría archivada", defaultBusinessUnitId: null },
      products: orphans,
    });

  async function reorder(list: ProductListItem[], index: number, direction: "up" | "down") {
    if (pending) return;
    setPending(true);
    setError(undefined);
    const result = await reorderProductsAction({
      categoryId: list[index].categoryId,
      ids: moveItem(list, index, direction).map((item) => item.id),
    });
    setPending(false);
    if (!result.ok) setError(result.message);
    else router.refresh();
  }

  const thumbnail = (item: ProductListItem) => {
    const image = item.imageMediaId ? media?.find((m) => m.id === item.imageMediaId) : undefined;
    return image ? <MediaThumbnail item={image} className="size-14 shrink-0" /> : null;
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <SearchBar
          className="flex-1"
          value={query}
          onChange={setQuery}
          placeholder="Buscar por nombre o código"
        />
        <div className="flex flex-wrap gap-2">
          <ListFilters
            activeCount={[category, type, state].filter(Boolean).length}
            onClear={() => {
              setCategory("");
              setType("");
              setState("");
            }}
          >
            <FilterSelect
              id={`${uid}-category`}
              label="Categoría"
              value={category}
              onChange={setCategory}
              allLabel="Todas"
              options={categories.map((c) => ({ value: c.id, label: c.label }))}
            />
            <FilterSelect
              id={`${uid}-type`}
              label="Tipo"
              value={type}
              onChange={setType}
              options={types.map((t) => ({ value: t, label: PRODUCT_TYPE_LABELS[t] }))}
            />
            <FilterSelect
              id={`${uid}-state`}
              label="Archivados"
              value={state}
              onChange={setState}
              allLabel="Los que se venden"
              options={[{ value: "archived", label: "Solo los archivados" }]}
            />
          </ListFilters>
        </div>
      </div>
      {error ? (
        <p role="alert" className="text-base font-medium text-danger">
          {error}
        </p>
      ) : null}
      {groups.length === 0 ? (
        <EmptyState
          title={filtering ? "No hay productos con esos datos" : "Todavía no hay productos"}
          description={
            filtering
              ? undefined
              : "Antes de cargar productos, armá las categorías en Catálogo → Categorías."
          }
        />
      ) : null}
      {groups.map((group) => (
        <section key={group.category.id} className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">{group.category.label}</h2>
          <CardList
            items={group.products}
            getKey={(item) => item.id}
            empty={{ title: "Sin productos" }}
            renderItem={(item) => {
              const index = group.products.indexOf(item);
              return (
                <Card className="flex flex-col gap-3">
                  <Link
                    href={`/admin/catalogo/${item.id}`}
                    className="flex items-center gap-3 rounded-ui hover:bg-muted"
                  >
                    {thumbnail(item)}
                    <div className="flex min-w-0 flex-col gap-1">
                      <CardTitle className="break-words">{item.name}</CardTitle>
                      <CardText>
                        {item.priceFrom ? "Desde " : ""}
                        {formatMoney(item.price)}
                      </CardText>
                      <div className="flex flex-wrap gap-1">
                        <StatusBadge>{PRODUCT_TYPE_LABELS[item.type]}</StatusBadge>
                        {item.sellWeb ? <StatusBadge tone="info">Web</StatusBadge> : null}
                        {item.sellPos ? <StatusBadge tone="info">Local</StatusBadge> : null}
                        {item.archived ? <StatusBadge tone="warning">Archivado</StatusBadge> : null}
                        {item.missingJumpConfig && !item.archived ? (
                          <StatusBadge tone="warning">Falta configurar el salto</StatusBadge>
                        ) : null}
                      </div>
                    </div>
                  </Link>
                  {!filtering && group.category.id !== "-" ? (
                    <ReorderButtons
                      name={item.name}
                      index={index}
                      count={group.products.length}
                      disabled={pending}
                      onMove={(direction) => void reorder(group.products, index, direction)}
                    />
                  ) : null}
                </Card>
              );
            }}
          />
        </section>
      ))}
    </div>
  );
}
