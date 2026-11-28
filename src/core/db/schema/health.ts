import { mysqlTable, varchar } from "drizzle-orm/mysql-core";
import { dateTimeColumn } from "../columns";

/** Señales de vida de los servicios (P18): el worker las actualiza cada minuto. Tabla técnica. */
export const serviceHeartbeats = mysqlTable("service_heartbeats", {
  service: varchar("service", { length: 40 }).primaryKey(),
  lastSeenAt: dateTimeColumn("last_seen_at").notNull(),
});
