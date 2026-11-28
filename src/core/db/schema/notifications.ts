import { index, mysqlTable, text, varchar } from "drizzle-orm/mysql-core";
import { dateTimeColumn, idColumn, primaryKeyColumn } from "../columns";

/**
 * Registro de notificaciones (P8). Tabla técnica: lleva sus propias fechas.
 * NO guarda el contenido del mensaje ni códigos: solo plantilla, destinatario, asunto y estado.
 */
export const notificationsLog = mysqlTable(
  "notifications_log",
  {
    id: primaryKeyColumn(),
    channel: varchar("channel", { length: 20 }).notNull().default("email"),
    template: varchar("template", { length: 60 }).notNull(),
    recipient: varchar("recipient", { length: 190 }).notNull(),
    /** Destinatario original cuando el envío se desvió (ambiente de test). */
    originalRecipient: varchar("original_recipient", { length: 190 }),
    subject: varchar("subject", { length: 200 }),
    relatedType: varchar("related_type", { length: 60 }),
    relatedId: idColumn("related_id"),
    /** `queued`, `sent`, `failed` o `skipped`. */
    status: varchar("status", { length: 30 }).notNull().default("queued"),
    providerMessageId: varchar("provider_message_id", { length: 120 }),
    error: text("error"),
    sentAt: dateTimeColumn("sent_at"),
    createdAt: dateTimeColumn("created_at")
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: dateTimeColumn("updated_at")
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdateFn(() => new Date()),
  },
  (table) => [
    index("notifications_log_related_idx").on(table.relatedType, table.relatedId),
    index("notifications_log_created_at_idx").on(table.createdAt),
  ],
);
