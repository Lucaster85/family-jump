import {
  boolean,
  date,
  foreignKey,
  index,
  int,
  mediumtext,
  mysqlTable,
  uniqueIndex,
  varchar,
  type AnyMySqlColumn,
} from "drizzle-orm/mysql-core";
import { auditColumns, dateTimeColumn, idColumn, primaryKeyColumn } from "../columns";
import { bookings } from "./bookings";
import { customers, organizations, participants } from "./customers";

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

/**
 * Una firma (o aceptación) de una versión exacta de un texto legal (C4). No se borra (K15): la tarea
 * del PDF y la fusión de fichas la modifican, y lo firmado lo protege su huella (`content_hash`).
 *
 * - `booking_id` (firma que vale solo para una reserva: grupos y saltadores sin identificar) queda sin
 *   clave foránea hasta que la etapa 4 cree las reservas.
 * - `signature_data` guarda la imagen en base64 solo hasta que la tarea la sube al almacenamiento
 *   privado junto con el PDF (K9).
 */
export const consentSignatures = mysqlTable(
  "consent_signatures",
  {
    id: primaryKeyColumn(),
    // Clave foránea con nombre propio (abajo): la automática supera los 64 caracteres de MySQL.
    legalDocumentVersionId: idColumn("legal_document_version_id").notNull(),
    legalDocumentId: idColumn("legal_document_id")
      .notNull()
      .references(() => legalDocuments.id),
    customerId: idColumn("customer_id")
      .notNull()
      .references(() => customers.id),
    signerFirstName: varchar("signer_first_name", { length: 80 }).notNull(),
    signerLastName: varchar("signer_last_name", { length: 80 }).notNull(),
    signerDocumentType: varchar("signer_document_type", { length: 30 }),
    signerDocumentNumber: varchar("signer_document_number", { length: 30 }),
    organizationId: idColumn("organization_id").references(() => organizations.id),
    /** Clave foránea desde la etapa 4 (RS4, U13). */
    bookingId: idColumn("booking_id").references((): AnyMySqlColumn => bookings.id),
    anonymousCount: int("anonymous_count").notNull().default(0),
    /** `web`, `checkin_tablet` o `group_link`. */
    channel: varchar("channel", { length: 30 }).notNull(),
    signatureData: mediumtext("signature_data"),
    signatureKey: varchar("signature_key", { length: 200 }),
    pdfKey: varchar("pdf_key", { length: 200 }),
    /** `pending`, `ready`, `failed` o `not_required` (una aceptación sin firma). */
    pdfStatus: varchar("pdf_status", { length: 30 }).notNull(),
    emailedAt: dateTimeColumn("emailed_at"),
    ip: varchar("ip", { length: 64 }),
    userAgent: varchar("user_agent", { length: 500 }),
    contentHash: varchar("content_hash", { length: 64 }).notNull(),
    signedAt: dateTimeColumn("signed_at").notNull(),
    expiresAt: dateTimeColumn("expires_at"),
    ...auditColumns(),
  },
  (table) => [
    foreignKey({
      name: "consent_signatures_version_fk",
      columns: [table.legalDocumentVersionId],
      foreignColumns: [legalDocumentVersions.id],
    }),
    index("consent_signatures_version_idx").on(table.legalDocumentVersionId),
    index("consent_signatures_customer_idx").on(table.customerId),
    index("consent_signatures_document_idx").on(table.legalDocumentId, table.signedAt),
    index("consent_signatures_booking_idx").on(table.bookingId),
    index("consent_signatures_organization_idx").on(table.organizationId),
  ],
);

/** A quién cubre una firma, con la copia de sus datos del momento. No se borra (K15). */
export const consentSignatureParticipants = mysqlTable(
  "consent_signature_participants",
  {
    id: primaryKeyColumn(),
    // Clave foránea con nombre propio (abajo): la automática supera los 64 caracteres de MySQL.
    consentSignatureId: idColumn("consent_signature_id").notNull(),
    participantId: idColumn("participant_id")
      .notNull()
      .references(() => participants.id),
    participantFirstName: varchar("participant_first_name", { length: 80 }).notNull(),
    participantLastName: varchar("participant_last_name", { length: 80 }).notNull(),
    participantBirthDate: date("participant_birth_date", { mode: "string" }),
    ...auditColumns(),
  },
  (table) => [
    foreignKey({
      name: "consent_signature_participants_signature_fk",
      columns: [table.consentSignatureId],
      foreignColumns: [consentSignatures.id],
    }),
    uniqueIndex("consent_signature_participants_unique").on(
      table.consentSignatureId,
      table.participantId,
    ),
    index("consent_signature_participants_participant_idx").on(table.participantId),
  ],
);
