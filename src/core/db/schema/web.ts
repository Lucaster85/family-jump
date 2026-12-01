import {
  boolean,
  index,
  int,
  json,
  mysqlTable,
  text,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import { auditColumns, dateTimeColumn, idColumn, primaryKeyColumn } from "../columns";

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

/**
 * Páginas de la web armadas con bloques (1.3). Lo que se ve en la web es la versión apuntada por
 * `published_version_id`; editar no cambia lo público hasta publicar.
 */
export const pages = mysqlTable(
  "pages",
  {
    id: primaryKeyColumn(),
    /** Dirección de la página: una sola palabra o varias con guiones (`cumpleanos`, `como-llegar`). */
    slug: varchar("slug", { length: 80 }).notNull(),
    title: varchar("title", { length: 150 }).notNull(),
    /** La página de inicio (`/`). Solo una; lo garantiza el código dentro de la transacción. */
    isHome: boolean("is_home").notNull().default(false),
    /** `draft` (todavía no publicada o despublicada) o `published`. */
    status: varchar("status", { length: 20 }).notNull().default("draft"),
    seoTitle: varchar("seo_title", { length: 150 }),
    seoDescription: varchar("seo_description", { length: 300 }),
    seoImageId: idColumn("seo_image_id"),
    publishedVersionId: idColumn("published_version_id"),
    /** El borrador: la versión que se está editando. Vacío si lo último que hay es lo publicado. */
    draftVersionId: idColumn("draft_version_id"),
    ...auditColumns(),
  },
  (table) => [uniqueIndex("pages_slug_unique").on(table.slug)],
);

/** Un bloque guardado: validado contra el esquema de su tipo (`src/core/web/blocks`). */
export interface StoredBlock {
  id: string;
  type: string;
  schemaVersion: number;
  visible: boolean;
  data: Record<string, unknown>;
}

/**
 * Versiones de una página. Una versión **publicada** nunca se edita (el historial se puede restaurar).
 * El **borrador** es la versión apuntada por `pages.draft_version_id` (sin `published_at`): se actualiza en
 * el lugar hasta que se publica; después, el próximo cambio crea un borrador nuevo.
 */
export const pageVersions = mysqlTable(
  "page_versions",
  {
    id: primaryKeyColumn(),
    pageId: idColumn("page_id")
      .notNull()
      .references(() => pages.id),
    blocks: json("blocks").$type<StoredBlock[]>().notNull(),
    note: varchar("note", { length: 200 }),
    publishedAt: dateTimeColumn("published_at"),
    ...auditColumns(),
  },
  (table) => [index("page_versions_page_idx").on(table.pageId, table.id)],
);

/**
 * Consultas que llegan por el formulario de la web (bandeja del sistema). Tienen datos personales de quien
 * escribe: se leen con el permiso de la web y se pueden borrar. No se guarda la dirección IP.
 */
export const contactInquiries = mysqlTable(
  "contact_inquiries",
  {
    id: primaryKeyColumn(),
    name: varchar("name", { length: 120 }).notNull(),
    email: varchar("email", { length: 150 }),
    phone: varchar("phone", { length: 40 }),
    message: text("message").notNull(),
    readAt: dateTimeColumn("read_at"),
    ...auditColumns(),
  },
  (table) => [index("contact_inquiries_created_idx").on(table.createdAt)],
);

/**
 * Banners promocionales de la web (1.5). Aparece el activo y vigente de mayor prioridad de cada
 * ubicación; fuera de su ventana (`starts_at` a `ends_at`, en UTC) desaparece solo.
 */
export const banners = mysqlTable(
  "banners",
  {
    id: primaryKeyColumn(),
    /** Nombre interno, para reconocerlo en la lista. */
    title: varchar("title", { length: 80 }).notNull(),
    /** `site_top` (todas las páginas) o `home_top` (solo el inicio). */
    placement: varchar("placement", { length: 20 }).notNull(),
    imageDesktopId: idColumn("image_desktop_id"),
    imageMobileId: idColumn("image_mobile_id"),
    text: varchar("text", { length: 120 }),
    buttonText: varchar("button_text", { length: 30 }),
    buttonTarget: varchar("button_target", { length: 300 }),
    startsAt: dateTimeColumn("starts_at"),
    endsAt: dateTimeColumn("ends_at"),
    priority: int("priority").notNull().default(0),
    active: boolean("active").notNull().default(true),
    ...auditColumns(),
  },
  (table) => [index("banners_placement_idx").on(table.placement, table.active)],
);

/**
 * Menú editable de la web (1.8): las entradas de la cabecera y del pie. Cada entrada lleva a una
 * página del gestor de contenidos (`page_id`) o a una dirección (`url`): una de las dos, nunca las dos.
 * Si no hay entradas en una ubicación, la web usa su menú automático.
 */
export const navigationItems = mysqlTable(
  "navigation_items",
  {
    id: primaryKeyColumn(),
    /** `header` o `footer`. */
    location: varchar("location", { length: 10 }).notNull(),
    label: varchar("label", { length: 40 }).notNull(),
    pageId: idColumn("page_id"),
    url: varchar("url", { length: 300 }),
    sortOrder: int("sort_order").notNull().default(0),
    visible: boolean("visible").notNull().default(true),
    ...auditColumns(),
  },
  (table) => [index("navigation_items_location_idx").on(table.location, table.sortOrder)],
);
