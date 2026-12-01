import { and, asc, eq, sql } from "drizzle-orm";
import type { DbExecutor } from "../db/client";
import { faqItems, faqSections } from "../db/schema";
import { newId } from "../ids";
import type { FaqItemRow, FaqSectionRow, SystemFaq, SystemFaqSection } from "./faq";

/** Lectura y escritura de las preguntas frecuentes (la lógica de juntar las fuentes está en `faq.ts`). */

export async function loadFaqRows(
  db: DbExecutor,
): Promise<{ sections: FaqSectionRow[]; items: FaqItemRow[] }> {
  const [sections, items] = await Promise.all([
    db
      .select({
        id: faqSections.id,
        systemKey: faqSections.systemKey,
        name: faqSections.name,
        sortOrder: faqSections.sortOrder,
        visible: faqSections.visible,
      })
      .from(faqSections)
      .orderBy(asc(faqSections.sortOrder)),
    db
      .select({
        id: faqItems.id,
        faqSectionId: faqItems.faqSectionId,
        systemKey: faqItems.systemKey,
        question: faqItems.question,
        answer: faqItems.answer,
        sortOrder: faqItems.sortOrder,
        visible: faqItems.visible,
      })
      .from(faqItems)
      .orderBy(asc(faqItems.sortOrder)),
  ]);
  return { sections, items };
}

/**
 * Crea las filas de lo que trae el sistema y todavía no tiene fila: las secciones al final de la
 * lista y las preguntas **al final de su sección** (`docs/17`, 3.1). Se puede llamar muchas veces:
 * la clave única hace que dos pedidos a la vez no dupliquen nada.
 */
export async function syncSystemFaq(
  db: DbExecutor,
  systemSections: readonly SystemFaqSection[],
  systemItems: readonly SystemFaq[],
): Promise<void> {
  const { sections, items } = await loadFaqRows(db);
  let nextSectionOrder = Math.max(-1, ...sections.map((section) => section.sortOrder)) + 1;
  const sectionIds = new Map(
    sections.filter((section) => section.systemKey).map((s) => [s.systemKey as string, s.id]),
  );

  for (const section of systemSections) {
    if (sectionIds.has(section.key)) continue;
    const id = newId();
    await db
      .insert(faqSections)
      .values({ id, systemKey: section.key, name: section.name, sortOrder: nextSectionOrder++ })
      .onDuplicateKeyUpdate({ set: { systemKey: sql`${faqSections.systemKey}` } });
    // Si otro pedido la creó primero, se usa esa.
    const [row] = await db
      .select({ id: faqSections.id })
      .from(faqSections)
      .where(eq(faqSections.systemKey, section.key));
    sectionIds.set(section.key, row.id);
  }

  const known = new Set(items.filter((item) => item.systemKey).map((i) => i.systemKey as string));
  const nextOrder = new Map<string, number>();
  for (const item of items)
    nextOrder.set(
      item.faqSectionId,
      Math.max(nextOrder.get(item.faqSectionId) ?? 0, item.sortOrder + 1),
    );

  for (const system of systemItems) {
    if (known.has(system.key)) continue;
    const sectionId = sectionIds.get(system.section);
    if (!sectionId) continue;
    const order = nextOrder.get(sectionId) ?? 0;
    nextOrder.set(sectionId, order + 1);
    await db
      .insert(faqItems)
      .values({ faqSectionId: sectionId, systemKey: system.key, sortOrder: order })
      .onDuplicateKeyUpdate({ set: { systemKey: sql`${faqItems.systemKey}` } });
  }
}

/** Mueve una sección una posición. Renumera todas de corrido para que el orden no tenga huecos ni empates. */
export async function moveSection(
  db: DbExecutor,
  id: string,
  direction: "up" | "down",
): Promise<boolean> {
  const rows = await db
    .select({ id: faqSections.id })
    .from(faqSections)
    .orderBy(asc(faqSections.sortOrder), asc(faqSections.id));
  const ids = swap(
    rows.map((row) => row.id),
    id,
    direction,
  );
  if (!ids) return false;
  for (const [index, sectionId] of ids.entries())
    await db.update(faqSections).set({ sortOrder: index }).where(eq(faqSections.id, sectionId));
  return true;
}

/** Mueve una pregunta una posición dentro de su sección. */
export async function moveItem(
  db: DbExecutor,
  id: string,
  direction: "up" | "down",
): Promise<boolean> {
  const [item] = await db
    .select({ sectionId: faqItems.faqSectionId })
    .from(faqItems)
    .where(eq(faqItems.id, id));
  if (!item) return false;
  const rows = await db
    .select({ id: faqItems.id })
    .from(faqItems)
    .where(eq(faqItems.faqSectionId, item.sectionId))
    .orderBy(asc(faqItems.sortOrder), asc(faqItems.id));
  const ids = swap(
    rows.map((row) => row.id),
    id,
    direction,
  );
  if (!ids) return false;
  for (const [index, itemId] of ids.entries())
    await db
      .update(faqItems)
      .set({ sortOrder: index })
      .where(and(eq(faqItems.id, itemId), eq(faqItems.faqSectionId, item.sectionId)));
  return true;
}

/** Lista con `id` movido una posición, o `null` si no existe o ya está en el borde. */
export function swap(ids: string[], id: string, direction: "up" | "down"): string[] | null {
  const index = ids.indexOf(id);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= ids.length) return null;
  const copy = [...ids];
  [copy[index], copy[target]] = [copy[target], copy[index]];
  return copy;
}
