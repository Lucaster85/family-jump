"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { PROMOTION_STATUS_TONES, type PromotionStatus } from "@/core/catalog/promotions";
import {
  Card,
  CardList,
  CardText,
  CardTitle,
  FilterSelect,
  ListFilters,
  ReorderButtons,
  StatusBadge,
} from "@/ui";
import { reorderPromotionsAction } from "../actions/promotion-actions";

export interface PromotionListItem {
  id: string;
  name: string;
  label: string;
  status: PromotionStatus;
  statusLabel: string;
  windows: string;
  channels: string;
}

const FILTERS: { value: string; label: string; statuses: PromotionStatus[] }[] = [
  { value: "current", label: "Activas y programadas", statuses: ["active", "scheduled"] },
  { value: "active", label: "Activas", statuses: ["active"] },
  { value: "scheduled", label: "Programadas", statuses: ["scheduled"] },
  { value: "paused", label: "Pausadas", statuses: ["paused"] },
  { value: "expired", label: "Vencidas", statuses: ["expired"] },
];

/**
 * Promociones (paso CA5) en el orden de la lista, que es la prioridad. Filtro por estado (por defecto,
 * activas y programadas). Subir o bajar una la cambia de lugar con la vecina que se ve.
 */
export function PromotionList({ items }: { items: PromotionListItem[] }) {
  const router = useRouter();
  const uid = React.useId();
  const [filter, setFilter] = React.useState("current");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const statuses = FILTERS.find((f) => f.value === filter)?.statuses;
  const visible = statuses ? items.filter((item) => statuses.includes(item.status)) : items;

  async function move(index: number, direction: "up" | "down") {
    const other = visible[direction === "up" ? index - 1 : index + 1];
    if (!other || pending) return;
    const order = items.map((item) => item.id);
    const a = order.indexOf(visible[index].id);
    const b = order.indexOf(other.id);
    [order[a], order[b]] = [order[b], order[a]];
    setPending(true);
    setError(undefined);
    const result = await reorderPromotionsAction({ ids: order });
    setPending(false);
    if (!result.ok) setError(result.message);
    else router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-base text-muted-foreground">
        Si dos promociones valen para lo mismo, se aplica la de más arriba; las que «se suman» se
        aplican además.
      </p>
      <div>
        <ListFilters
          activeCount={filter === "current" ? 0 : 1}
          onClear={() => setFilter("current")}
          title="Estado"
        >
          <FilterSelect
            id={`${uid}-status`}
            label="Estado"
            value={filter}
            onChange={setFilter}
            allLabel="Todas"
            options={FILTERS.map((f) => ({ value: f.value, label: f.label }))}
          />
        </ListFilters>
      </div>
      {error ? (
        <p role="alert" className="text-base font-medium text-danger">
          {error}
        </p>
      ) : null}
      <CardList
        items={visible}
        getKey={(item) => item.id}
        empty={
          items.length === 0
            ? {
                title: "Todavía no hay promociones",
                description:
                  "Cargá un 2x1, un porcentaje o un precio especial con «Nueva promoción».",
              }
            : { title: "No hay promociones en ese estado" }
        }
        renderItem={(item) => {
          const index = visible.indexOf(item);
          return (
            <Card className="flex flex-col gap-3">
              <Link
                href={`/admin/catalogo/promociones/${item.id}`}
                className="flex flex-col gap-1 rounded-ui hover:bg-muted"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-2xl font-bold">{item.label}</span>
                  <StatusBadge tone={PROMOTION_STATUS_TONES[item.status]}>
                    {item.statusLabel}
                  </StatusBadge>
                </div>
                <CardTitle className="break-words">{item.name}</CardTitle>
                <CardText className="text-sm">{item.windows}</CardText>
                <CardText className="text-sm">{item.channels}</CardText>
              </Link>
              <ReorderButtons
                name={item.name}
                index={index}
                count={visible.length}
                disabled={pending}
                onMove={(direction) => void move(index, direction)}
              />
            </Card>
          );
        }}
      />
    </div>
  );
}
