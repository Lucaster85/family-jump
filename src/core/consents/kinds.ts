import type { ModuleKey } from "../modules/modules";

/** Los cuatro tipos de texto legal (K6). Cada uno tiene un uso en el código; no se crean otros. */
export const LEGAL_KINDS = ["jump_waiver", "group_waiver", "web_terms", "privacy"] as const;
export type LegalKind = (typeof LEGAL_KINDS)[number];

/** Dirección pública de los textos que se aceptan en la web. */
export const PUBLIC_LEGAL_PATHS: Partial<Record<LegalKind, string>> = {
  web_terms: "/terminos",
  privacy: "/privacidad",
};

/** Tipos que se ven según los módulos prendidos: el de grupos, solo con "Grupos y contingentes". */
export function visibleLegalKinds(enabled: readonly ModuleKey[]): LegalKind[] {
  return LEGAL_KINDS.filter((kind) => kind !== "group_waiver" || enabled.includes("groups"));
}

/** La vigencia de una firma en palabras: "una vez por año", "cada 180 días" o "solo cuando cambia el texto". */
export function validityText(days: number | null): string {
  if (!days) return "solo cuando cambia el texto";
  if (days === 365) return "una vez por año";
  if (days % 365 === 0) return `cada ${days / 365} años`;
  if (days === 30) return "una vez por mes";
  return `cada ${days} días`;
}
