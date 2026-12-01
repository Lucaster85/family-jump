import { z } from "zod";
import { isId } from "../ids";
import { safeLink } from "./links";

/**
 * Menú editable de la web: lógica pura. Las entradas llevan a una página del gestor de contenidos o a
 * una dirección segura. Una entrada que apunta a una página que no está publicada (o que se borró) no
 * se muestra: nunca queda un enlace que lleve a un error.
 */

export const NAV_LOCATIONS = [
  { value: "header", label: "Cabecera" },
  { value: "footer", label: "Pie" },
] as const;

export type NavLocation = (typeof NAV_LOCATIONS)[number]["value"];

export const MAX_NAV_ITEMS = 8;

export interface NavRow {
  id: string;
  location: NavLocation;
  label: string;
  pageId: string | null;
  url: string | null;
  sortOrder: number;
  visible: boolean;
}

export interface NavPage {
  id: string;
  slug: string;
  isHome: boolean;
  published: boolean;
}

export interface NavLink {
  label: string;
  href: string;
}

/** El destino de una entrada: una página (publicada) o una dirección segura. `null` si no hay a dónde llevar. */
export function navTarget(
  row: Pick<NavRow, "pageId" | "url">,
  pages: ReadonlyMap<string, NavPage>,
): string | null {
  if (row.pageId) {
    const page = pages.get(row.pageId);
    if (!page || !page.published) return null;
    return page.isHome ? "/" : `/${page.slug}`;
  }
  return safeLink(row.url);
}

/** Las entradas de una ubicación, en orden, solo las visibles y con destino válido. */
export function resolveNavigation(
  rows: readonly NavRow[],
  location: NavLocation,
  pages: ReadonlyMap<string, NavPage>,
): NavLink[] {
  return rows
    .filter((row) => row.location === location && row.visible)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id))
    .flatMap((row) => {
      const href = navTarget(row, pages);
      return href ? [{ label: row.label, href }] : [];
    });
}

/** Lo que carga la persona: una entrada que lleva a una página o a una dirección. */
export const navItemInputSchema = z
  .object({
    location: z.enum(["header", "footer"]),
    label: z
      .string()
      .trim()
      .min(1, "Falta el texto")
      .max(40, "El texto tiene como máximo 40 caracteres"),
    kind: z.enum(["page", "url"]),
    pageId: z.string().refine(isId, "La página elegida no es válida").nullable(),
    url: z.string().trim().max(300, "La dirección tiene como máximo 300 caracteres"),
  })
  .superRefine((value, ctx) => {
    if (value.kind === "page" && !value.pageId)
      ctx.addIssue({ code: "custom", path: ["pageId"], message: "Elegí una página" });
    if (value.kind === "url" && safeLink(value.url) === null)
      ctx.addIssue({
        code: "custom",
        path: ["url"],
        message:
          "La dirección tiene que empezar con https:// o ser una página del sitio (como /cumples)",
      });
  });

export type NavItemInput = z.infer<typeof navItemInputSchema>;
