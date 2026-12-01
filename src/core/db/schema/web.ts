import {
  boolean,
  index,
  int,
  mysqlTable,
  text,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import { auditColumns, idColumn, primaryKeyColumn } from "../columns";

/**
 * Secciones de la página pública de preguntas frecuentes (1.9). El local las ordena y las renombra.
 * `system_key` marca las secciones que trae el sistema (las de las preguntas nuestras); vacío = del local.
 */
export const faqSections = mysqlTable(
  "faq_sections",
  {
    id: primaryKeyColumn(),
    systemKey: varchar("system_key", { length: 40 }),
    name: varchar("name", { length: 120 }).notNull(),
    sortOrder: int("sort_order").notNull().default(0),
    visible: boolean("visible").notNull().default(true),
    ...auditColumns(),
  },
  (table) => [uniqueIndex("faq_sections_system_key_unique").on(table.systemKey)],
);

/**
 * Preguntas frecuentes, con dos fuentes (`docs/17`, sección 3.1):
 * - **Nuestras** (`system_key` con valor): el texto vive en el código (`src/content/faq`); acá solo
 *   se guarda en qué orden se muestran y si están visibles.
 * - **Del local** (`system_key` vacío): pregunta y respuesta (texto enriquecido acotado) editables.
 */
export const faqItems = mysqlTable(
  "faq_items",
  {
    id: primaryKeyColumn(),
    faqSectionId: idColumn("faq_section_id")
      .notNull()
      .references(() => faqSections.id),
    systemKey: varchar("system_key", { length: 80 }),
    question: varchar("question", { length: 300 }),
    answer: text("answer"),
    sortOrder: int("sort_order").notNull().default(0),
    visible: boolean("visible").notNull().default(true),
    ...auditColumns(),
  },
  (table) => [
    uniqueIndex("faq_items_system_key_unique").on(table.systemKey),
    index("faq_items_section_idx").on(table.faqSectionId, table.sortOrder),
  ],
);
