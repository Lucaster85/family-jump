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
