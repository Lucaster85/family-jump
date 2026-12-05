import {
  boolean,
  date,
  decimal,
  index,
  int,
  mysqlTable,
  time,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import {
  archivedColumn,
  auditColumns,
  dateTimeColumn,
  idColumn,
  primaryKeyColumn,
} from "../columns";
import { products, productVariants } from "./catalog";
import { locations } from "./locations";
import { mediaAssets } from "./media";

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

/**
 * Promociones automáticas (plan de la etapa 3, paso CA5): N por M, porcentaje, monto y precio fijo. Dos
 * ventanas: **cuándo vale** (el día y la hora del uso) y **cuándo se puede comprar**. Se recorren en el
 * orden de la lista; `combinable` dice si se suma con otras. Sede opcional (R2).
 */
export const promotions = mysqlTable(
  "promotions",
  {
    id: primaryKeyColumn(),
    locationId: idColumn("location_id").references(() => locations.id),
    /** Se ve en la web y en el detalle de la compra. */
    name: varchar("name", { length: 80 }).notNull(),
    publicDescription: varchar("public_description", { length: 200 }),
    imageMediaId: idColumn("image_media_id").references(() => mediaAssets.id),
    showOnWeb: boolean("show_on_web").notNull().default(false),
    /** `n_for_m`, `percent`, `amount` o `fixed_price`. */
    type: varchar("type", { length: 30 }).notNull(),
    /** N de "lleva N, paga M". */
    buyQuantity: int("buy_quantity"),
    /** M de "lleva N, paga M". */
    payQuantity: int("pay_quantity"),
    percent: decimal("percent", { precision: 5, scale: 2 }),
    /** Monto de descuento por unidad o precio fijo. */
    amount: decimal("amount", { precision: 12, scale: 2 }),
    minQuantity: int("min_quantity"),
    channelWeb: boolean("channel_web").notNull().default(true),
    channelPos: boolean("channel_pos").notNull().default(true),
    // Ventana de uso.
    weekdays: varchar("weekdays", { length: 7 }).notNull().default("1234567"),
    timeFrom: time("time_from"),
    timeTo: time("time_to"),
    useDateFrom: date("use_date_from", { mode: "string" }),
    useDateTo: date("use_date_to", { mode: "string" }),
    holidayMode: varchar("holiday_mode", { length: 30 }).notNull().default("as_weekday"),
    // Ventana de venta.
    saleStartsAt: dateTimeColumn("sale_starts_at"),
    saleEndsAt: dateTimeColumn("sale_ends_at"),
    combinable: boolean("combinable").notNull().default(false),
    /** Falso: en pausa. */
    isActive: boolean("is_active").notNull().default(true),
    position: int("position").notNull(),
    archivedAt: archivedColumn(),
    ...auditColumns(),
  },
  (table) => [
    index("promotions_position_idx").on(table.position),
    index("promotions_active_idx").on(table.isActive, table.archivedAt),
    index("promotions_location_idx").on(table.locationId),
    index("promotions_image_idx").on(table.imageMediaId),
  ],
);

/** Productos de una promoción (R18): se eligen uno por uno; valen para todas sus variantes. */
export const promotionProducts = mysqlTable(
  "promotion_products",
  {
    id: primaryKeyColumn(),
    promotionId: idColumn("promotion_id")
      .notNull()
      .references(() => promotions.id),
    productId: idColumn("product_id")
      .notNull()
      .references(() => products.id),
    ...auditColumns(),
  },
  (table) => [
    uniqueIndex("promotion_products_unique").on(table.promotionId, table.productId),
    index("promotion_products_product_idx").on(table.productId),
  ],
);
