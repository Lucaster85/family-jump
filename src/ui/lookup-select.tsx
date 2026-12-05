"use client";

import * as React from "react";
import { BottomSheet } from "./dialog";
import { Field, describedBy, type FieldProps } from "./field";
import { ChevronDown } from "./icons";
import { SearchBar } from "./search-bar";
import { EmptyState, ErrorState, LoadingState } from "./states";
import { cn } from "./cn";
import { inputClasses } from "./primitives/input";
import { useDebouncedValue } from "./use-debounced-value";

export interface LookupItem {
  id: string;
  name: string;
  /** Un dato más para reconocerlo (documento, teléfono…). Solo en búsquedas propias. */
  detail?: string;
  /** El código corto que devuelven algunos lookups (por ejemplo, el tipo de producto). */
  code?: string;
}

/** Búsqueda propia (una acción del servidor con su permiso), para datos que un lookup no puede dar. */
export type LookupSearch = (query: string, limit: number) => Promise<LookupItem[] | null>;

type LookupSelectProps = Omit<FieldProps, "htmlFor" | "children"> & {
  id: string;
  /** Clave del lookup: se consulta `GET /api/lookups/<clave>`. */
  lookupKey?: string;
  /**
   * En vez de un lookup, una búsqueda propia (K20 de la etapa 2): por ejemplo, clientes, que nunca
   * salen de un lookup. Devuelve `null` si falló. Se usa una de las dos, nunca ambas.
   */
  search?: LookupSearch;
  value: string | null;
  onChange: (value: string | null, item: LookupItem | null) => void;
  /** Nombre del valor inicial (el selector solo conoce el identificador). */
  initialLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  limit?: number;
  /** Solo los elementos con uno de estos códigos (por ejemplo, ciertos tipos de producto). */
  codes?: readonly string[];
  /** Elementos que no se ofrecen (por ejemplo, el propio producto). */
  excludeIds?: readonly string[];
};

type LoadState =
  { status: "loading" } | { status: "error" } | { status: "ready"; items: LookupItem[] };

/**
 * Selector que se llena desde un lookup (`/api/lookups/<clave>`), con búsqueda.
 * El único selector de datos del sistema: ninguna pantalla arma su propio desplegable de datos.
 */
export function LookupSelect({
  id,
  label,
  error,
  hint,
  required,
  className,
  lookupKey,
  search,
  value,
  onChange,
  initialLabel,
  placeholder = "Elegí una opción",
  disabled,
  limit = 20,
  codes,
  excludeIds,
}: LookupSelectProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [selectedLabel, setSelectedLabel] = React.useState(initialLabel ?? "");
  const [attempt, setAttempt] = React.useState(0);
  const [state, setState] = React.useState<LoadState>({ status: "loading" });
  const debouncedQuery = useDebouncedValue(query, 300);

  // La búsqueda propia se guarda en una referencia: una función nueva en cada render no repite el pedido.
  const searchRef = React.useRef(search);
  React.useEffect(() => {
    searchRef.current = search;
  }, [search]);
  const usesSearch = Boolean(search);

  React.useEffect(() => {
    if (!open) return;
    const text = debouncedQuery.trim();
    if (usesSearch) {
      let cancelled = false;
      searchRef
        .current?.(text, limit)
        .then((items) => {
          if (cancelled) return;
          setState(items ? { status: "ready", items } : { status: "error" });
        })
        .catch(() => !cancelled && setState({ status: "error" }));
      return () => {
        cancelled = true;
      };
    }
    const controller = new AbortController();
    const params = new URLSearchParams({ limit: String(limit) });
    if (text) params.set("q", text);
    fetch(`/api/lookups/${encodeURIComponent(lookupKey ?? "")}?${params}`, {
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) throw new Error("lookup");
        return response.json() as Promise<{ items: LookupItem[] }>;
      })
      .then((data) => setState({ status: "ready", items: data.items }))
      .catch((failure) => {
        if ((failure as Error).name !== "AbortError") setState({ status: "error" });
      });
    return () => controller.abort();
  }, [open, debouncedQuery, lookupKey, usesSearch, limit, attempt]);

  const shown =
    state.status === "ready"
      ? state.items.filter(
          (item) => (!codes || codes.includes(item.code ?? "")) && !excludeIds?.includes(item.id),
        )
      : [];

  function pick(item: LookupItem | null) {
    setSelectedLabel(item?.name ?? "");
    onChange(item?.id ?? null, item);
    setOpen(false);
  }

  return (
    <Field
      label={label}
      htmlFor={id}
      error={error}
      hint={hint}
      required={required}
      className={className}
    >
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        onClick={() => {
          setState({ status: "loading" });
          setQuery("");
          setOpen(true);
        }}
        className={cn(inputClasses, "flex items-center justify-between text-left")}
        {...describedBy(id, error, hint)}
      >
        <span className={value ? "text-foreground" : "text-muted-foreground"}>
          {value ? selectedLabel || value : placeholder}
        </span>
        <ChevronDown className="size-5 text-muted-foreground" aria-hidden="true" />
      </button>
      <BottomSheet open={open} onOpenChange={setOpen} title={label}>
        <SearchBar value={query} onChange={setQuery} />
        <div className="min-h-32">
          {state.status === "loading" ? <LoadingState /> : null}
          {state.status === "error" ? (
            <ErrorState
              onRetry={() => {
                setState({ status: "loading" });
                setAttempt((n) => n + 1);
              }}
            />
          ) : null}
          {state.status === "ready" && shown.length === 0 ? (
            <EmptyState title="Sin resultados" description="Probá con otra búsqueda." />
          ) : null}
          {state.status === "ready" && shown.length > 0 ? (
            <ul role="listbox" aria-label={label} className="flex flex-col">
              {shown.map((item) => (
                <li key={item.id} role="option" aria-selected={item.id === value}>
                  <button
                    type="button"
                    onClick={() => pick(item)}
                    className={cn(
                      "min-h-11 w-full rounded-ui px-3 py-1 text-left text-base hover:bg-muted",
                      item.id === value && "bg-muted font-semibold",
                    )}
                  >
                    <span className="block">{item.name}</span>
                    {item.detail ? (
                      <span className="block text-sm text-muted-foreground">{item.detail}</span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        {!required && value ? (
          <button
            type="button"
            onClick={() => pick(null)}
            className="min-h-11 text-base font-medium text-danger"
          >
            Quitar selección
          </button>
        ) : null}
      </BottomSheet>
    </Field>
  );
}
