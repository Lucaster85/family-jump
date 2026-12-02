import {
  boolean,
  index,
  int,
  mediumtext,
  mysqlTable,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import { auditColumns, dateTimeColumn, idColumn, primaryKeyColumn } from "../columns";

/**
 * Textos legales versionados y firmas (etapa 2, módulo "Consentimientos"; `docs/09`, sección 5.2).
 *
 * Los cuatro tipos de documento son fijos (K6) y los crea una migración con identificador fijo; el
 * cliente edita nombre, texto y vigencia. Una versión publicada no se edita ni se borra (K7).
 */
export const legalDocuments = mysqlTable(
  "legal_documents",
  {
    id: primaryKeyColumn(),
    /** `jump_waiver`, `group_waiver`, `web_terms` o `privacy`. */
    kind: varchar("kind", { length: 30 }).notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    /** Se firma (con imagen) o se acepta (sin imagen). */
    requiresSignature: boolean("requires_signature").notNull(),
    /** Días que vale una firma; vacío = no vence. */
    validityDays: int("validity_days"),
    ...auditColumns(),
  },
  (table) => [uniqueIndex("legal_documents_kind_unique").on(table.kind)],
);

/** Cada versión de un texto legal: una sola en borrador por documento (K7). No se borra (K15). */
export const legalDocumentVersions = mysqlTable(
  "legal_document_versions",
  {
    id: primaryKeyColumn(),
    legalDocumentId: idColumn("legal_document_id")
      .notNull()
      .references(() => legalDocuments.id),
    versionNumber: int("version_number").notNull(),
    /** Markdown acotado (el de la web). */
    content: mediumtext("content").notNull(),
    /** SHA-256 del texto, se calcula al publicar. */
    contentHash: varchar("content_hash", { length: 64 }),
    /** `draft`, `published` o `retired`. */
    status: varchar("status", { length: 30 }).notNull(),
    requiresResign: boolean("requires_resign").notNull().default(true),
    changeNote: varchar("change_note", { length: 300 }),
    publishedAt: dateTimeColumn("published_at"),
    publishedBy: idColumn("published_by"),
    ...auditColumns(),
  },
  (table) => [
    uniqueIndex("legal_document_versions_number_unique").on(
      table.legalDocumentId,
      table.versionNumber,
    ),
    index("legal_document_versions_status_idx").on(table.legalDocumentId, table.status),
  ],
);
