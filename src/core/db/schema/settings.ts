import { json, mysqlTable, uniqueIndex, varchar } from "drizzle-orm/mysql-core";
import { auditColumns, primaryKeyColumn } from "../columns";

/**
 * Configuración de la instalación (P7). Una fila por clave del registro de `core/settings`.
 * `updated_by` es el de auditoría estándar.
 */
export const settings = mysqlTable(
  "settings",
  {
    id: primaryKeyColumn(),
    /** `platform` (la configura el superadmin) o `business` (la edita el admin del cliente). */
    scope: varchar("scope", { length: 20 }).notNull(),
    key: varchar("key", { length: 100 }).notNull(),
    value: json("value").$type<unknown>().notNull(),
    ...auditColumns(),
  },
  (table) => [uniqueIndex("settings_scope_key_unique").on(table.scope, table.key)],
);
