import { z } from "zod";
import { normalizeText } from "../text";

/**
 * Unidades de negocio y categorías (plan de la etapa 3, paso CA1): reglas puras, sin base de datos.
 *
 * - Categorías en **dos niveles como máximo** (R5): una categoría de primer nivel puede tener
 *   subcategorías; una subcategoría no tiene hijas.
 * - Los nombres no se repiten entre hermanas no archivadas (las unidades, entre todas las no
 *   archivadas), **sin distinguir mayúsculas ni acentos**: "Gastronomía" y "gastronomia" son el mismo.
 */

export class CatalogError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "CatalogError";
  }
}

export const NAME_MAX = 60;

const name = z
  .string()
  .trim()
  .min(1, "Falta el nombre")
  .max(NAME_MAX, `El nombre tiene hasta ${NAME_MAX} caracteres`);
const id = z.string().length(26);

export const businessUnitInputSchema = z.object({ name });
export type BusinessUnitInput = z.infer<typeof businessUnitInputSchema>;

export const categoryInputSchema = z.object({
  name,
  /** Madre (solo de primer nivel). Vacía: categoría de primer nivel. */
  parentId: id.nullable().default(null),
  /** Unidad de negocio que se propone al cargar un producto de la categoría. */
  defaultBusinessUnitId: id.nullable().default(null),
});
export type CategoryInput = z.infer<typeof categoryInputSchema>;

/** Clave para comparar nombres: sin mayúsculas, sin acentos y sin espacios de más. */
export function nameKey(value: string): string {
  return normalizeText(value).replace(/\s+/g, " ");
}

/** ¿Hay otro elemento (distinto de `exceptId`) con el mismo nombre? */
export function isNameTaken(
  value: string,
  others: readonly { id: string; name: string }[],
  exceptId?: string,
): boolean {
  const key = nameKey(value);
  return others.some((other) => other.id !== exceptId && nameKey(other.name) === key);
}

export interface CategoryRow {
  id: string;
  name: string;
  parentId: string | null;
  defaultBusinessUnitId: string | null;
  position: number;
}

export interface CategoryNode extends CategoryRow {
  children: CategoryRow[];
}

const byPosition = (a: { position: number; name: string }, b: { position: number; name: string }) =>
  a.position - b.position || a.name.localeCompare(b.name, "es");

/**
 * Arma el árbol de dos niveles, en el orden de la lista. Una subcategoría cuya madre no está (archivada)
 * no se muestra: no puede pasar, porque no se archiva una categoría con subcategorías.
 */
export function buildCategoryTree(rows: readonly CategoryRow[]): CategoryNode[] {
  const roots = rows.filter((row) => row.parentId === null).sort(byPosition);
  return roots.map((root) => ({
    ...root,
    children: rows.filter((row) => row.parentId === root.id).sort(byPosition),
  }));
}

/**
 * Valida dónde va una categoría (R5). `parent` es la madre elegida (o `null`); `hasChildren`, si la
 * categoría que se edita ya tiene subcategorías.
 */
export function checkCategoryPlacement(options: {
  categoryId?: string;
  parent: { id: string; parentId: string | null } | null;
  hasChildren: boolean;
}): void {
  const { categoryId, parent, hasChildren } = options;
  if (!parent) return;
  if (categoryId && parent.id === categoryId)
    throw new CatalogError("invalid_parent", "Una categoría no puede estar adentro de sí misma.");
  if (parent.parentId !== null)
    throw new CatalogError(
      "too_deep",
      "Una subcategoría no puede tener subcategorías: elegí una categoría de primer nivel.",
    );
  if (hasChildren)
    throw new CatalogError(
      "has_children",
      "Esta categoría tiene subcategorías: no puede pasar a ser una subcategoría.",
    );
}

/**
 * Un nuevo orden tiene que traer exactamente los mismos elementos que la lista actual, sin repetir.
 * Así, si alguien cambió la lista mientras tanto, el orden no se guarda a medias.
 */
export function checkReorder(currentIds: readonly string[], nextIds: readonly string[]): void {
  const current = new Set(currentIds);
  const next = new Set(nextIds);
  if (
    next.size !== nextIds.length ||
    next.size !== current.size ||
    [...next].some((value) => !current.has(value))
  )
    throw new CatalogError(
      "stale_order",
      "La lista cambió mientras la ordenabas. Volvé a cargar la pantalla y probá de nuevo.",
    );
}

/** "1 producto", "3 categorías": para los mensajes. */
export function countLabel(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
