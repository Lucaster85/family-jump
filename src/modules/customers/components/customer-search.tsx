"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import * as React from "react";
import { FilterSelect, ListFilters, SearchBar, useDebouncedValue } from "@/ui";

/**
 * Buscador de la lista de clientes: el texto vive en la dirección (`?buscar=`), así la lista la arma
 * el servidor (con permiso) y el foco queda en el buscador al entrar, para escribir de una.
 */
export function CustomerSearch({ initial }: { initial: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [value, setValue] = React.useState(initial);
  const debounced = useDebouncedValue(value, 300);
  const wrapper = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    wrapper.current?.querySelector("input")?.focus();
  }, []);

  React.useEffect(() => {
    const current = params.get("buscar") ?? "";
    if (debounced.trim() === current) return;
    const next = new URLSearchParams(params.toString());
    if (debounced.trim()) next.set("buscar", debounced.trim());
    else next.delete("buscar");
    router.replace(`${pathname}${next.size ? `?${next}` : ""}`);
  }, [debounced, params, pathname, router]);

  return (
    <div ref={wrapper}>
      <SearchBar
        value={value}
        onChange={setValue}
        placeholder="Buscar por nombre, documento, teléfono o email"
      />
    </div>
  );
}

/** Filtros de la lista de clientes (en la dirección, como el buscador). */
export function CustomerFilters({ pendingLink }: { pendingLink: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const update = (value: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set("vinculo", value);
    else next.delete("vinculo");
    router.replace(`${pathname}${next.size ? `?${next}` : ""}`);
  };
  return (
    <ListFilters activeCount={pendingLink ? 1 : 0} onClear={() => update(null)}>
      <FilterSelect
        id="customers-link"
        label="Cuenta web"
        value={pendingLink ? "pendiente" : ""}
        onChange={(value) => update(value || null)}
        options={[{ value: "pendiente", label: "Con vínculo pendiente" }]}
      />
    </ListFilters>
  );
}
