import {
  boolean,
  check,
  date,
  index,
  int,
  mysqlTable,
  text,
  uniqueIndex,
  varchar,
  type AnyMySqlColumn,
} from "drizzle-orm/mysql-core";
import {
  archivedColumn,
  auditColumns,
  dateTimeColumn,
  idColumn,
  primaryKeyColumn,
} from "../columns";
import { sql } from "drizzle-orm";
import { users } from "./auth";

/**
 * Clientes (adultos responsables) y participantes (quien salta), etapa 2 (`docs/09`, sección 5.1).
 * Los clientes son núcleo: no dependen de ningún módulo (K1).
 *
 * - Sin clave única por documento (K4): los duplicados se avisan al cargar y se resuelven fusionando.
 * - Cada dato de búsqueda guarda su copia normalizada (K3, `src/core/customers/normalize.ts`).
 * - Una ficha fusionada queda apuntando a la que sobrevive (`merged_into_id`) y archivada.
 */
export const customers = mysqlTable(
  "customers",
  {
    id: primaryKeyColumn(),
    firstName: varchar("first_name", { length: 80 }).notNull(),
    lastName: varchar("last_name", { length: 80 }).notNull(),
    /** `dni`, `passport` u `other`. */
    documentType: varchar("document_type", { length: 30 }),
    /** Como se escribió. */
    documentNumber: varchar("document_number", { length: 30 }),
    documentNormalized: varchar("document_normalized", { length: 30 }),
    email: varchar("email", { length: 190 }),
    emailNormalized: varchar("email_normalized", { length: 190 }),
    phone: varchar("phone", { length: 40 }),
    phoneNormalized: varchar("phone_normalized", { length: 20 }),
    birthDate: date("birth_date", { mode: "string" }),
    /** La cuenta web del cliente, si tiene. Una cuenta, una ficha. */
    userId: idColumn("user_id").references(() => users.id),
    /** `reception`, `web`, `import` o `neftis_migration`. */
    source: varchar("source", { length: 30 }).notNull(),
    /** Saldo de puntos importado de Neftis (bloque H), hasta que exista la fidelización. */
    importedPoints: int("imported_points"),
    /** Puede tener datos de salud: nunca sale en listas ni búsquedas (K18). */
    notes: text("notes"),
    mergedIntoId: idColumn("merged_into_id").references((): AnyMySqlColumn => customers.id),
    mergedAt: dateTimeColumn("merged_at"),
    archivedAt: archivedColumn(),
    ...auditColumns(),
  },
  (table) => [
    uniqueIndex("customers_user_id_unique").on(table.userId),
    index("customers_name_idx").on(table.lastName, table.firstName),
    index("customers_document_idx").on(table.documentNormalized),
    index("customers_email_idx").on(table.emailNormalized),
    index("customers_phone_idx").on(table.phoneNormalized),
    index("customers_merged_into_idx").on(table.mergedIntoId),
  ],
);

/**
 * Participantes: quien usa el servicio, niño o adulto. La fecha de nacimiento es obligatoria en los
 * formularios pero puede faltar en la base (importaciones, K5).
 */
export const participants = mysqlTable(
  "participants",
  {
    id: primaryKeyColumn(),
    firstName: varchar("first_name", { length: 80 }).notNull(),
    lastName: varchar("last_name", { length: 80 }).notNull(),
    birthDate: date("birth_date", { mode: "string" }),
    documentType: varchar("document_type", { length: 30 }),
    documentNumber: varchar("document_number", { length: 30 }),
    documentNormalized: varchar("document_normalized", { length: 30 }),
    /** Alergias, cuidados: datos de salud, solo para quien los necesita en el ingreso (K18). */
    notes: text("notes"),
    mergedIntoId: idColumn("merged_into_id").references((): AnyMySqlColumn => participants.id),
    mergedAt: dateTimeColumn("merged_at"),
    archivedAt: archivedColumn(),
    ...auditColumns(),
  },
  (table) => [
    index("participants_name_idx").on(table.lastName, table.firstName),
    index("participants_document_idx").on(table.documentNormalized),
  ],
);

/**
 * Quién es responsable de quién. Un chico puede tener dos responsables; el adulto que salta es su
 * propio participante (`self`, como mucho uno por cliente, lo garantiza el código).
 */
export const customerParticipants = mysqlTable(
  "customer_participants",
  {
    id: primaryKeyColumn(),
    customerId: idColumn("customer_id")
      .notNull()
      .references(() => customers.id),
    participantId: idColumn("participant_id")
      .notNull()
      .references(() => participants.id),
    /** `self`, `parent`, `guardian` u `other`. */
    relationship: varchar("relationship", { length: 30 }).notNull(),
    ...auditColumns(),
  },
  (table) => [
    uniqueIndex("customer_participants_unique").on(table.customerId, table.participantId),
    index("customer_participants_participant_idx").on(table.participantId),
  ],
);

/**
 * Instituciones: escuelas, empresas, grupos (módulo "Grupos y contingentes", K19). El responsable es
 * un cliente de la base.
 */
export const organizations = mysqlTable(
  "organizations",
  {
    id: primaryKeyColumn(),
    name: varchar("name", { length: 150 }).notNull(),
    /** `school`, `company` u `other`. */
    kind: varchar("kind", { length: 30 }).notNull(),
    /** CUIT, solo dígitos. */
    taxId: varchar("tax_id", { length: 11 }),
    contactName: varchar("contact_name", { length: 150 }),
    contactEmail: varchar("contact_email", { length: 190 }),
    contactPhone: varchar("contact_phone", { length: 40 }),
    responsibleCustomerId: idColumn("responsible_customer_id").references(() => customers.id),
    notes: text("notes"),
    archivedAt: archivedColumn(),
    ...auditColumns(),
  },
  (table) => [index("organizations_name_idx").on(table.name)],
);

/**
 * Datos para una factura A (o B con datos): de un cliente o de una institución, nunca de los dos.
 * Uno por dueño está marcado por defecto (lo garantiza el código en la misma transacción).
 */
export const billingProfiles = mysqlTable(
  "billing_profiles",
  {
    id: primaryKeyColumn(),
    customerId: idColumn("customer_id").references(() => customers.id),
    organizationId: idColumn("organization_id").references(() => organizations.id),
    /** CUIT, solo dígitos. */
    taxId: varchar("tax_id", { length: 11 }).notNull(),
    legalName: varchar("legal_name", { length: 150 }).notNull(),
    /** `registered`, `monotax`, `exempt` o `final_consumer`. */
    vatCondition: varchar("vat_condition", { length: 30 }).notNull(),
    fiscalAddress: varchar("fiscal_address", { length: 250 }).notNull(),
    isDefault: boolean("is_default").notNull().default(false),
    archivedAt: archivedColumn(),
    ...auditColumns(),
  },
  (table) => [
    index("billing_profiles_customer_idx").on(table.customerId),
    index("billing_profiles_organization_idx").on(table.organizationId),
    check(
      "billing_profiles_one_owner",
      sql`(${table.customerId} is null) <> (${table.organizationId} is null)`,
    ),
  ],
);

/**
 * Historial de aceptaciones y bajas de comunicaciones de marketing, como prueba (`docs/14`, sección 4).
 * Cada cambio agrega una fila con el texto que se mostró; nunca se edita ni se borra (K15, K17). El
 * estado actual de un canal es su última fila; sin filas, no aceptó.
 */
export const marketingConsents = mysqlTable(
  "marketing_consents",
  {
    id: primaryKeyColumn(),
    customerId: idColumn("customer_id")
      .notNull()
      .references(() => customers.id),
    /** `email` o `whatsapp`. */
    channel: varchar("channel", { length: 30 }).notNull(),
    /** `opt_in` u `opt_out`. */
    action: varchar("action", { length: 30 }).notNull(),
    textShown: varchar("text_shown", { length: 500 }).notNull(),
    /** `signup`, `portal`, `reception` o `import`. */
    source: varchar("source", { length: 30 }).notNull(),
    ...auditColumns(),
  },
  (table) => [
    index("marketing_consents_customer_idx").on(table.customerId, table.channel, table.createdAt),
  ],
);

/**
 * Pedidos para vincular una cuenta web nueva con una ficha que ya existía (`docs/14`, sección 2.2).
 * Hasta que el pedido no está `verified`, la cuenta no ve nada de la ficha encontrada.
 */
export const customerLinkRequests = mysqlTable(
  "customer_link_requests",
  {
    id: primaryKeyColumn(),
    userId: idColumn("user_id")
      .notNull()
      .references(() => users.id),
    /** La ficha que ya existía (la que se encontró). */
    customerId: idColumn("customer_id")
      .notNull()
      .references(() => customers.id),
    /** La ficha que creó la cuenta al completar sus datos (se une a la encontrada al verificar). */
    requesterCustomerId: idColumn("requester_customer_id").references(() => customers.id),
    /** `email_match`, `email_code` o `reception`. */
    method: varchar("method", { length: 30 }).notNull(),
    /** `pending`, `verified`, `rejected` o `expired`. */
    status: varchar("status", { length: 30 }).notNull(),
    /** Hash del código (como el del PIN): el código nunca se guarda. */
    codeHash: varchar("code_hash", { length: 200 }),
    codeExpiresAt: dateTimeColumn("code_expires_at"),
    attempts: int("attempts").notNull().default(0),
    resolvedAt: dateTimeColumn("resolved_at"),
    resolvedBy: idColumn("resolved_by"),
    ...auditColumns(),
  },
  (table) => [
    index("customer_link_requests_customer_idx").on(table.customerId, table.status),
    index("customer_link_requests_user_idx").on(table.userId, table.status),
  ],
);
