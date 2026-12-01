import { asc, eq } from "drizzle-orm";
import type { DbExecutor } from "../db/client";
import { navigationItems, pages } from "../db/schema";
import {
  resolveNavigation,
  type NavLink,
  type NavLocation,
  type NavPage,
  type NavRow,
} from "./navigation";

/** Lectura del menú editable (la lógica de qué se muestra está en `navigation.ts`). */

export async function loadNavRows(db: DbExecutor): Promise<NavRow[]> {
  const rows = await db
    .select()
    .from(navigationItems)
    .orderBy(
      asc(navigationItems.location),
      asc(navigationItems.sortOrder),
      asc(navigationItems.id),
    );
  return rows.map((row) => ({
    id: row.id,
    location: row.location as NavLocation,
    label: row.label,
    pageId: row.pageId,
    url: row.url,
    sortOrder: row.sortOrder,
    visible: row.visible,
  }));
}

export async function loadNavPages(db: DbExecutor): Promise<Map<string, NavPage>> {
  const rows = await db
    .select({ id: pages.id, slug: pages.slug, isHome: pages.isHome, status: pages.status })
    .from(pages);
  return new Map(
    rows.map((row) => [
      row.id,
      { id: row.id, slug: row.slug, isHome: row.isHome, published: row.status === "published" },
    ]),
  );
}

/**
 * Las entradas del menú de una ubicación listas para dibujar, o `null` si todavía no hay ninguna cargada
 * (la web usa entonces su menú automático). Si hay entradas pero ninguna se puede mostrar, devuelve una
 * lista vacía: el local decidió tener ese menú.
 */
export async function loadNavigation(
  db: DbExecutor,
  location: NavLocation,
): Promise<NavLink[] | null> {
  const rows = (await loadNavRows(db)).filter((row) => row.location === location);
  if (rows.length === 0) return null;
  return resolveNavigation(rows, location, await loadNavPages(db));
}

/** Mueve una entrada una posición dentro de su ubicación, renumerando todas de corrido. */
export async function moveNavItem(
  db: DbExecutor,
  id: string,
  direction: "up" | "down",
): Promise<boolean> {
  const [item] = await db
    .select({ location: navigationItems.location })
    .from(navigationItems)
    .where(eq(navigationItems.id, id));
  if (!item) return false;
  const siblings = await db
    .select({ id: navigationItems.id })
    .from(navigationItems)
    .where(eq(navigationItems.location, item.location))
    .orderBy(asc(navigationItems.sortOrder), asc(navigationItems.id));
  const ids = siblings.map((row) => row.id);
  const index = ids.indexOf(id);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= ids.length) return false;
  [ids[index], ids[target]] = [ids[target], ids[index]];
  for (const [position, itemId] of ids.entries())
    await db
      .update(navigationItems)
      .set({ sortOrder: position })
      .where(eq(navigationItems.id, itemId));
  return true;
}
