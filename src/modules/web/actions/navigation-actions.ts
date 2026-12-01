"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { navigationItems, pages } from "@/core/db/schema";
import { newId } from "@/core/ids";
import { isModuleEnabled } from "@/core/modules";
import { MAX_NAV_ITEMS, navItemInputSchema } from "@/core/web";
import { moveNavItem } from "@/core/web/navigation-store";
import { defineAction } from "@/modules/_shared/action";
import { ActionError } from "@/modules/_shared/errors";

const access = { kind: "staff", permission: "web.manage" } as const;
const id = z.string().length(26);
const location = z.enum(["header", "footer"]);
const notFound = () => new ActionError("not_found", "Esa entrada ya no existe.");

/** Crea o edita una entrada del menú. Una entrada lleva a una página del gestor o a una dirección segura. */
export const saveNavItemAction = defineAction({
  name: "navigation.save",
  invalidatesWebContent: true,
  access,
  input: z.object({ id: id.optional(), item: navItemInputSchema }),
  transactional: true,
  handler: async ({ id: itemId, item }, { db }) => {
    if (item.kind === "page") {
      const [page] = await db
        .select({ id: pages.id })
        .from(pages)
        .where(eq(pages.id, item.pageId as string));
      if (!page) throw new ActionError("page_missing", "La página elegida ya no existe.");
    }
    const values = {
      label: item.label,
      pageId: item.kind === "page" ? item.pageId : null,
      url: item.kind === "url" ? item.url : null,
    };
    if (itemId) {
      const [row] = await db
        .select({ id: navigationItems.id })
        .from(navigationItems)
        .where(eq(navigationItems.id, itemId));
      if (!row) throw notFound();
      await db.update(navigationItems).set(values).where(eq(navigationItems.id, itemId));
      return { id: itemId };
    }
    const existing = await db
      .select({ sortOrder: navigationItems.sortOrder })
      .from(navigationItems)
      .where(eq(navigationItems.location, item.location));
    if (existing.length >= MAX_NAV_ITEMS)
      throw new ActionError("too_many", `El menú puede tener hasta ${MAX_NAV_ITEMS} entradas.`);
    const created = newId();
    await db.insert(navigationItems).values({
      id: created,
      location: item.location,
      ...values,
      sortOrder: Math.max(-1, ...existing.map((row) => row.sortOrder)) + 1,
    });
    return { id: created };
  },
});

export const moveNavItemAction = defineAction({
  name: "navigation.move",
  invalidatesWebContent: true,
  access,
  input: z.object({ id, direction: z.enum(["up", "down"]) }),
  transactional: true,
  handler: async ({ id, direction }, { db }) => {
    await moveNavItem(db, id, direction);
  },
});

export const setNavItemVisibleAction = defineAction({
  name: "navigation.setVisible",
  invalidatesWebContent: true,
  access,
  input: z.object({ id, visible: z.boolean() }),
  transactional: true,
  handler: async ({ id, visible }, { db }) => {
    const [row] = await db
      .select({ id: navigationItems.id })
      .from(navigationItems)
      .where(eq(navigationItems.id, id));
    if (!row) throw notFound();
    await db.update(navigationItems).set({ visible }).where(eq(navigationItems.id, id));
  },
});

export const deleteNavItemAction = defineAction({
  name: "navigation.delete",
  invalidatesWebContent: true,
  access,
  input: z.object({ id }),
  transactional: true,
  handler: async ({ id }, { db }) => {
    const [row] = await db
      .select({ id: navigationItems.id })
      .from(navigationItems)
      .where(eq(navigationItems.id, id));
    if (!row) throw notFound();
    await db.delete(navigationItems).where(eq(navigationItems.id, id));
  },
});

/** Borra todas las entradas de una ubicación: la web vuelve a usar su menú automático. */
export const resetNavigationAction = defineAction({
  name: "navigation.reset",
  invalidatesWebContent: true,
  access,
  input: z.object({ location }),
  transactional: true,
  handler: async ({ location }, { db }) => {
    await db.delete(navigationItems).where(eq(navigationItems.location, location));
  },
});

/**
 * Carga como entradas editables el menú automático actual (Inicio, preguntas frecuentes y contacto),
 * para empezar a editarlo. Solo si esa ubicación todavía no tiene entradas.
 */
export const seedNavigationAction = defineAction({
  name: "navigation.seed",
  invalidatesWebContent: true,
  access,
  input: z.object({ location }),
  transactional: true,
  handler: async ({ location }, { db }) => {
    const existing = await db
      .select({ id: navigationItems.id })
      .from(navigationItems)
      .where(eq(navigationItems.location, location));
    if (existing.length > 0) throw new ActionError("not_empty", "Este menú ya tiene entradas.");
    const entries = [
      { label: "Inicio", url: "/" },
      ...((await isModuleEnabled("cms"))
        ? [{ label: "Preguntas frecuentes", url: "/preguntas-frecuentes" }]
        : []),
      { label: "Contacto", url: "/#contacto" },
    ];
    for (const [index, entry] of entries.entries())
      await db
        .insert(navigationItems)
        .values({ id: newId(), location, label: entry.label, url: entry.url, sortOrder: index });
  },
});
