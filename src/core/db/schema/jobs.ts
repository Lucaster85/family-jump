import { index, int, json, mysqlTable, text, uniqueIndex, varchar } from "drizzle-orm/mysql-core";
import { dateTimeColumn, primaryKeyColumn } from "../columns";

/**
 * Cola de tareas (P6). Es una tabla técnica: lleva sus propias fechas y no las columnas de actor
 * (está en la lista de excepciones de auditoría).
 */
export const jobs = mysqlTable(
  "jobs",
  {
    id: primaryKeyColumn(),
    type: varchar("type", { length: 60 }).notNull(),
    payload: json("payload").$type<unknown>().notNull(),
    /** `pending`, `running`, `done`, `failed` (falló y espera el reintento) o `dead`. */
    status: varchar("status", { length: 30 }).notNull().default("pending"),
    attempts: int("attempts").notNull().default(0),
    maxAttempts: int("max_attempts").notNull().default(5),
    runAt: dateTimeColumn("run_at").notNull(),
    lockedAt: dateTimeColumn("locked_at"),
    lockedBy: varchar("locked_by", { length: 60 }),
    lastError: text("last_error"),
    dedupeKey: varchar("dedupe_key", { length: 120 }),
    createdAt: dateTimeColumn("created_at")
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: dateTimeColumn("updated_at")
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdateFn(() => new Date()),
  },
  (table) => [
    index("jobs_status_run_at_idx").on(table.status, table.runAt),
    uniqueIndex("jobs_dedupe_key_unique").on(table.dedupeKey),
  ],
);
