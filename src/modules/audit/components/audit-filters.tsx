"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import * as React from "react";
import { FilterSelect, ListFilters, LookupSelect } from "@/ui";

/** Filtros del registro de auditoría: por persona y por acción. Viven en la dirección (se pueden compartir). */
export function AuditFilters({ actions, actorLabel }: { actions: string[]; actorLabel?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const action = params.get("accion") ?? "";
  const actor = params.get("persona");

  function update(changes: Record<string, string | null>) {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    next.delete("pagina");
    router.push(`${pathname}?${next.toString()}`);
  }

  return (
    <ListFilters
      activeCount={(action ? 1 : 0) + (actor ? 1 : 0)}
      onClear={() => update({ accion: null, persona: null })}
    >
      <FilterSelect
        id="audit-action"
        label="Acción"
        value={action}
        onChange={(value) => update({ accion: value || null })}
        options={actions.map((value) => ({ value, label: value }))}
      />
      <LookupSelect
        id="audit-actor"
        label="Persona"
        lookupKey="staff-members"
        value={actor}
        initialLabel={actorLabel}
        onChange={(id) => update({ persona: id })}
      />
    </ListFilters>
  );
}
