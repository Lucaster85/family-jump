import { index, int, json, mysqlTable, text, varchar } from "drizzle-orm/mysql-core";
import { auditColumns, dateTimeColumn, idColumn, primaryKeyColumn } from "../columns";

/**
 * Registro de acciones sensibles (P12, U9). **Sin `updated_at`: nunca se modifica**, y no existen
 * funciones para modificarlo o borrarlo. Lo común queda cubierto por las cuatro columnas de cada tabla.
 * Tabla técnica: lleva su propio `created_at` y sus campos de actor.
 */
export const auditLog = mysqlTable(
  "audit_log",
  {
    id: primaryKeyColumn(),
    /** `staff`, `superadmin`, `customer` o `system`. */
    actorType: varchar("actor_type", { length: 20 }).notNull(),
    actorStaffMemberId: idColumn("actor_staff_member_id"),
    actorUserId: idColumn("actor_user_id"),
    /** Quien autorizó con su PIN en el momento, si hubo (P15). */
    authorizedByStaffMemberId: idColumn("authorized_by_staff_member_id"),
    action: varchar("action", { length: 80 }).notNull(),
    entityType: varchar("entity_type", { length: 60 }).notNull(),
    entityId: idColumn("entity_id"),
    before: json("before").$type<unknown>(),
    after: json("after").$type<unknown>(),
    reason: varchar("reason", { length: 500 }),
    locationId: idColumn("location_id"),
    deviceId: idColumn("device_id"),
    ip: varchar("ip", { length: 64 }),
    createdAt: dateTimeColumn("created_at")
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    index("audit_log_entity_idx").on(table.entityType, table.entityId),
    index("audit_log_created_at_idx").on(table.createdAt),
    index("audit_log_actor_staff_idx").on(table.actorStaffMemberId),
    index("audit_log_actor_user_idx").on(table.actorUserId),
  ],
);

/** Trabajos de importación (P12). Los archivos van al almacenamiento privado y se borran al terminar. */
export const importJobs = mysqlTable(
  "import_jobs",
  {
    id: primaryKeyColumn(),
    type: varchar("type", { length: 60 }).notNull(),
    /** `uploaded`, `validating`, `ready`, `importing`, `done`, `failed` o `cancelled`. */
    status: varchar("status", { length: 30 }).notNull().default("uploaded"),
    /** Clave del archivo en el espacio PRIVADO; nula cuando ya se borró. */
    fileKey: varchar("file_key", { length: 190 }),
    originalFilename: varchar("original_filename", { length: 255 }).notNull(),
    totalRows: int("total_rows").notNull().default(0),
    validRows: int("valid_rows").notNull().default(0),
    errorRows: int("error_rows").notNull().default(0),
    /** `[{ row, column, message }]`: nunca la fila completa. */
    errorReport: json("error_report").$type<{ row: number; column: string; message: string }[]>(),
    relatedType: varchar("related_type", { length: 60 }),
    relatedId: idColumn("related_id"),
    locationId: idColumn("location_id"),
    finishedAt: dateTimeColumn("finished_at"),
    note: text("note"),
    ...auditColumns(),
  },
  (table) => [index("import_jobs_created_at_idx").on(table.createdAt)],
);
