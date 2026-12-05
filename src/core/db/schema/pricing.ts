import { date, decimal, index, int, mysqlTable, time, varchar } from "drizzle-orm/mysql-core";
import { archivedColumn, auditColumns, idColumn, primaryKeyColumn } from "../columns";
import { products, productVariants } from "./catalog";
import { locations } from "./locations";

/**
 * Reglas de precio (plan de la etapa 3, paso CA4): precio por día, franja, feriado, fechas y modalidad.
 * Se usa **la primera de la lista** que coincide (sección 4.2). La sede es opcional (R2): vacía vale para
 * todas.
 */
export const priceRules = mysqlTable(
  "price_rules",
  {
    id: primaryKeyColumn(),
    productId: idColumn("product_id")
      .notNull()
      .references(() => products.id),
    locationId: idColumn("location_id").references(() => locations.id),
    /** Vacía: todas las modalidades (variantes). */
    productVariantId: idColumn("product_variant_id").references(() => productVariants.id),
    /** Lo ve el cliente en la web: "Lunes a jueves". */
    name: varchar("name", { length: 60 }).notNull(),
    /** 1 = lunes … 7 = domingo, en orden y sin repetir. */
    weekdays: varchar("weekdays", { length: 7 }).notNull().default("1234567"),
    timeFrom: time("time_from"),
    timeTo: time("time_to"),
    dateFrom: date("date_from", { mode: "string" }),
    dateTo: date("date_to", { mode: "string" }),
    /** `as_weekday`, `include` o `exclude` (R9). */
    holidayMode: varchar("holiday_mode", { length: 30 }).notNull().default("as_weekday"),
    price: decimal("price", { precision: 12, scale: 2 }).notNull(),
    position: int("position").notNull(),
    archivedAt: archivedColumn(),
    ...auditColumns(),
  },
  (table) => [
    index("price_rules_product_idx").on(table.productId, table.position),
    index("price_rules_location_idx").on(table.locationId),
    index("price_rules_variant_idx").on(table.productVariantId),
  ],
);
