import { z } from "zod";
import { safeLink } from "./links";

/**
 * Texto enriquecido de la web = **Markdown acotado** (decisión W1). Se guarda como texto y se dibuja
 * solo con: párrafos, negrita, cursiva, listas, saltos de línea y links. Nunca se guarda ni se
 * dibuja HTML. Los links tienen que ser seguros (ver `safeLink`).
 */

/** Etiquetas que el dibujo del texto enriquecido deja pasar. */
export const RICH_TEXT_ALLOWED_ELEMENTS = [
  "p",
  "strong",
  "em",
  "ul",
  "ol",
  "li",
  "br",
  "a",
] as const;

/** Destinos de todos los links `[texto](destino)` y `<destino>` del texto. */
export function linkTargets(markdown: string): string[] {
  const targets: string[] = [];
  for (const match of markdown.matchAll(/\]\(\s*<?([^)\s>]*)[^)]*\)/g)) targets.push(match[1]);
  for (const match of markdown.matchAll(/<([a-z][a-z0-9+.-]*:[^>\s]*)>/gi)) targets.push(match[1]);
  return targets;
}

/** Links del texto que no son seguros. Vacío: está todo bien. */
export function unsafeLinks(markdown: string): string[] {
  return linkTargets(markdown).filter((target) => safeLink(target) === null);
}

/** Esquema de un texto enriquecido: largo acotado y sin links peligrosos. */
export function richTextSchema(max: number) {
  return z
    .string()
    .trim()
    .min(1, "Falta el texto")
    .max(max, `Tiene que tener como máximo ${max} caracteres`)
    .refine(
      (value) => unsafeLinks(value).length === 0,
      "Hay un link que no es válido: usá direcciones que empiecen con https://, o del propio sitio",
    );
}

/** Texto plano (sin marcas) para datos estructurados y para buscar. */
export function markdownToText(markdown: string): string {
  return markdown
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]*>/g, "")
    .replace(/(\*\*|__|\*|_|`)/g, "")
    .replace(/^\s*([-*+]|\d+\.)\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}
