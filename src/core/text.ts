/** Quita acentos y mayúsculas: "Día" y "dia" son lo mismo. Para buscadores. */
export function normalizeText(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}
