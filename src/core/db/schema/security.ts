import { index, int, json, mysqlTable, primaryKey, varchar } from "drizzle-orm/mysql-core";
import { dateTimeColumn, idColumn } from "../columns";

/**
 * Claves de idempotencia (P10, D16): un formulario sensible lleva una clave generada al abrirlo; si
 * llega dos veces, la segunda devuelve el resultado guardado y no ejecuta de nuevo.
 * Tabla técnica: lleva su propia fecha.
 */
export const idempotencyKeys = mysqlTable(
  "idempotency_keys",
  {
    key: varchar("key", { length: 64 }).notNull(),
    action: varchar("action", { length: 80 }).notNull(),
    /** Quién la usó: una clave no vale para otra persona. */
    actor: idColumn("actor"),
    result: json("result").$type<unknown>(),
    createdAt: dateTimeColumn("created_at")
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    primaryKey({ columns: [table.key, table.action] }),
    index("idempotency_keys_created_at_idx").on(table.createdAt),
  ],
);

/** Contadores del límite de pedidos (P10). Ventana fija: una fila por clave y ventana. */
export const rateLimitCounters = mysqlTable(
  "rate_limit_counters",
  {
    key: varchar("key", { length: 190 }).notNull(),
    windowStart: dateTimeColumn("window_start").notNull(),
    count: int("count").notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.key, table.windowStart] }),
    index("rate_limit_counters_window_idx").on(table.windowStart),
  ],
);
