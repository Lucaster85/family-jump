/** Opciones fijas de instituciones y facturación. Sin base de datos: las usan también las pantallas. */

export const ORGANIZATION_KINDS = ["school", "company", "other"] as const;
export const ORGANIZATION_KIND_LABELS: Record<(typeof ORGANIZATION_KINDS)[number], string> = {
  school: "Escuela",
  company: "Empresa",
  other: "Otro",
};

export const VAT_CONDITIONS = ["registered", "monotax", "exempt", "final_consumer"] as const;
export type VatCondition = (typeof VAT_CONDITIONS)[number];
export const VAT_CONDITION_LABELS: Record<VatCondition, string> = {
  registered: "Responsable Inscripto",
  monotax: "Monotributo",
  exempt: "Exento",
  final_consumer: "Consumidor final",
};
