import { z } from "zod";

/**
 * Direcciones de las páginas. Una página del CMS **no puede pisar una ruta del sistema**: esta lista
 * se completa con cada ruta pública nueva (una prueba estructural falla si falta alguna).
 */
export const RESERVED_SLUGS: readonly string[] = [
  "admin",
  "api",
  "cuenta",
  "ingresar",
  "crear-cuenta",
  "recuperar-clave",
  "verificar-email",
  "reservar",
  "ayuda",
  "preguntas-frecuentes",
  "vista-previa",
  // Etapa 2: textos legales públicos y firma en la tablet del local.
  "terminos",
  "privacidad",
  "firma",
  "sitemap.xml",
  "robots.txt",
  "favicon.ico",
];

const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function isReservedSlug(slug: string): boolean {
  return RESERVED_SLUGS.includes(slug) || slug.startsWith("_");
}

/** Dirección válida: minúsculas, números y guiones, hasta 80 caracteres, y que no sea una ruta del sistema. */
export const slugSchema = z
  .string()
  .trim()
  .min(1, "Falta la dirección")
  .max(80, "La dirección tiene como máximo 80 caracteres")
  .regex(SLUG_PATTERN, "Usá solo minúsculas, números y guiones (por ejemplo, como-llegar)")
  .refine(
    (slug) => !isReservedSlug(slug),
    "Esa dirección está reservada por el sistema: elegí otra",
  );

/** Arma una dirección a partir de un título: sin acentos, en minúsculas y con guiones. */
export function slugify(title: string): string {
  return title
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

export type PageState = "draft" | "published" | "changed";

/** Estado visible de una página: sin publicar, publicada, o publicada con cambios sin publicar. */
export function pageState(input: { status: string; hasDraft: boolean }): PageState {
  if (input.status !== "published") return "draft";
  return input.hasDraft ? "changed" : "published";
}
