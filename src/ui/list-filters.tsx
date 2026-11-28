"use client";

import * as React from "react";
import { BottomSheet } from "./dialog";
import { Filter } from "./icons";
import { Button } from "./primitives/button";
import { Select, type SelectOption } from "./select";

/**
 * Panel de filtros de las listas, con "Limpiar filtros". En celular sube desde abajo.
 * El único panel de filtros del sistema: toda lista lo usa.
 */
export function ListFilters({
  activeCount,
  onClear,
  children,
  title = "Filtros",
}: {
  /** Cuántos filtros están aplicados (se muestra en el botón). */
  activeCount: number;
  onClear: () => void;
  /** Los filtros: uno o más `FilterSelect`. */
  children: React.ReactNode;
  title?: string;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)} aria-haspopup="dialog">
        <Filter className="size-5" aria-hidden="true" />
        {title}
        {activeCount > 0 ? (
          <span className="rounded-full bg-brand px-2 text-sm text-brand-foreground">
            {activeCount}
          </span>
        ) : null}
      </Button>
      <BottomSheet
        open={open}
        onOpenChange={setOpen}
        title={title}
        footer={
          <>
            <Button variant="outline" onClick={onClear} disabled={activeCount === 0}>
              Limpiar filtros
            </Button>
            <Button onClick={() => setOpen(false)}>Listo</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">{children}</div>
      </BottomSheet>
    </>
  );
}

/** Un filtro de lista: selector con la opción "Todos". El valor vacío significa "sin filtrar". */
export function FilterSelect({
  id,
  label,
  value,
  onChange,
  options,
  allLabel = "Todos",
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  allLabel?: string;
}) {
  return (
    <Select
      id={id}
      label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      options={options}
      placeholder={allLabel}
    />
  );
}
