"use server";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { faqItems, faqSections } from "@/core/db/schema";
import { newId } from "@/core/ids";
import { richTextSchema } from "@/core/web";
import { moveItem, moveSection } from "@/core/web/faq-store";
import { defineAction } from "@/modules/_shared/action";
import { ActionError } from "@/modules/_shared/errors";

const access = { kind: "staff", permission: "faq.manage" } as const;
const id = z.string().length(26);
const direction = z.enum(["up", "down"]);
const name = z.string().trim().min(1, "Falta el nombre").max(120);
const question = z.string().trim().min(1, "Falta la pregunta").max(300);
const answer = richTextSchema(4000);

const notFound = () => new ActionError("not_found", "Ese elemento ya no existe.");

export const createFaqSectionAction = defineAction({
  name: "faq.createSection",
  invalidatesWebContent: true,
  access,
  input: z.object({ name }),
  transactional: true,
  handler: async ({ name }, { db }) => {
    const rows = await db.select({ sortOrder: faqSections.sortOrder }).from(faqSections);
    const sortOrder = Math.max(-1, ...rows.map((row) => row.sortOrder)) + 1;
    const created = newId();
    await db.insert(faqSections).values({ id: created, name, sortOrder });
    return { id: created };
  },
});

export const renameFaqSectionAction = defineAction({
  name: "faq.renameSection",
  invalidatesWebContent: true,
  access,
  input: z.object({ id, name }),
  transactional: true,
  handler: async ({ id, name }, { db }) => {
    const [section] = await db.select().from(faqSections).where(eq(faqSections.id, id));
    if (!section) throw notFound();
    await db.update(faqSections).set({ name }).where(eq(faqSections.id, id));
  },
});

export const setFaqSectionVisibleAction = defineAction({
  name: "faq.setSectionVisible",
  invalidatesWebContent: true,
  access,
  input: z.object({ id, visible: z.boolean() }),
  transactional: true,
  handler: async ({ id, visible }, { db }) => {
    const [section] = await db.select().from(faqSections).where(eq(faqSections.id, id));
    if (!section) throw notFound();
    await db.update(faqSections).set({ visible }).where(eq(faqSections.id, id));
  },
});

export const moveFaqSectionAction = defineAction({
  name: "faq.moveSection",
  invalidatesWebContent: true,
  access,
  input: z.object({ id, direction }),
  transactional: true,
  handler: async ({ id, direction }, { db }) => {
    await moveSection(db, id, direction);
  },
});

/** Solo se borra una sección **del local y vacía**: las nuestras se ocultan, no se borran. */
export const deleteFaqSectionAction = defineAction({
  name: "faq.deleteSection",
  invalidatesWebContent: true,
  access,
  input: z.object({ id }),
  transactional: true,
  handler: async ({ id }, { db }) => {
    const [section] = await db.select().from(faqSections).where(eq(faqSections.id, id));
    if (!section) throw notFound();
    if (section.systemKey)
      throw new ActionError(
        "system_section",
        "Esta sección es del sistema: no se borra, pero podés ocultarla.",
      );
    const items = await db
      .select({ id: faqItems.id })
      .from(faqItems)
      .where(eq(faqItems.faqSectionId, id))
      .limit(1);
    if (items.length > 0)
      throw new ActionError("not_empty", "Primero borrá las preguntas de esta sección.");
    await db.delete(faqSections).where(eq(faqSections.id, id));
  },
});

export const createFaqItemAction = defineAction({
  name: "faq.createItem",
  invalidatesWebContent: true,
  access,
  input: z.object({ sectionId: id, question, answer }),
  transactional: true,
  handler: async ({ sectionId, question, answer }, { db }) => {
    const [section] = await db.select().from(faqSections).where(eq(faqSections.id, sectionId));
    if (!section) throw notFound();
    const rows = await db
      .select({ sortOrder: faqItems.sortOrder })
      .from(faqItems)
      .where(eq(faqItems.faqSectionId, sectionId));
    const sortOrder = Math.max(-1, ...rows.map((row) => row.sortOrder)) + 1;
    const created = newId();
    await db
      .insert(faqItems)
      .values({ id: created, faqSectionId: sectionId, question, answer, sortOrder });
    return { id: created };
  },
});

/** Solo las preguntas **del local** se editan: el texto de las nuestras vive en el código. */
export const updateFaqItemAction = defineAction({
  name: "faq.updateItem",
  invalidatesWebContent: true,
  access,
  input: z.object({ id, question, answer }),
  transactional: true,
  handler: async ({ id, question, answer }, { db }) => {
    const [item] = await db.select().from(faqItems).where(eq(faqItems.id, id));
    if (!item) throw notFound();
    if (item.systemKey)
      throw new ActionError(
        "system_item",
        "Esta pregunta es del sistema: no se edita, pero podés ocultarla.",
      );
    await db.update(faqItems).set({ question, answer }).where(eq(faqItems.id, id));
  },
});

export const setFaqItemVisibleAction = defineAction({
  name: "faq.setItemVisible",
  invalidatesWebContent: true,
  access,
  input: z.object({ id, visible: z.boolean() }),
  transactional: true,
  handler: async ({ id, visible }, { db }) => {
    const [item] = await db.select().from(faqItems).where(eq(faqItems.id, id));
    if (!item) throw notFound();
    await db.update(faqItems).set({ visible }).where(eq(faqItems.id, id));
  },
});

export const moveFaqItemAction = defineAction({
  name: "faq.moveItem",
  invalidatesWebContent: true,
  access,
  input: z.object({ id, direction }),
  transactional: true,
  handler: async ({ id, direction }, { db }) => {
    await moveItem(db, id, direction);
  },
});

export const deleteFaqItemAction = defineAction({
  name: "faq.deleteItem",
  invalidatesWebContent: true,
  access,
  input: z.object({ id }),
  transactional: true,
  handler: async ({ id }, { db }) => {
    const [item] = await db.select().from(faqItems).where(eq(faqItems.id, id));
    if (!item) throw notFound();
    if (item.systemKey)
      throw new ActionError(
        "system_item",
        "Esta pregunta es del sistema: no se borra, pero podés ocultarla.",
      );
    await db.delete(faqItems).where(eq(faqItems.id, id));
  },
});
