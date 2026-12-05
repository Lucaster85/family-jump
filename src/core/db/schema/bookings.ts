import {
  boolean,
  date,
  index,
  int,
  mysqlTable,
  time,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import { archivedColumn, auditColumns, idColumn, primaryKeyColumn } from "../columns";
import { products } from "./catalog";
import { locations } from "./locations";

/**
 * Reservas y aforo (módulo `bookings`; plan de la etapa 4). Paso RS1: zonas, reglas de aforo
 * (plantillas) y configuración de salto de un producto.
 */

/**
 * Zonas de una sede (A1): un área con **capacidad propia** (personas a la vez) y su **recambio** por
 * defecto. Las edades no van en la zona sino en cada salto. Se archivan; el orden es el de la lista.
 */
export const zones = mysqlTable(
  "zones",
  {
    id: primaryKeyColumn(),
    locationId: idColumn("location_id")
      .notNull()
      .references(() => locations.id),
    name: varchar("name", { length: 60 }).notNull(),
    capacity: int("capacity").notNull(),
    turnoverMinutes: int("turnover_minutes").notNull().default(10),
    /** Color del tablero: `blue`, `green`, `orange`, `purple`, `pink` o `teal`. */
    color: varchar("color", { length: 20 }).notNull().default("blue"),
    position: int("position").notNull(),
    archivedAt: archivedColumn(),
    ...auditColumns(),
  },
  (table) => [index("zones_location_idx").on(table.locationId, table.position)],
);

/**
 * Reglas de aforo de una zona (A2): una lista ordenada, como las reglas de precio. Cada una con su
 * ventana (días, horas, feriado y fechas) y una capacidad y/o un recambio. **Gana la primera que
 * coincide**; si ninguna, valen los de la zona.
 */
export const slotTemplates = mysqlTable(
  "slot_templates",
  {
    id: primaryKeyColumn(),
    zoneId: idColumn("zone_id")
      .notNull()
      .references(() => zones.id),
    name: varchar("name", { length: 60 }).notNull(),
    /** 1 = lunes … 7 = domingo, en orden y sin repetir. */
    weekdays: varchar("weekdays", { length: 7 }).notNull().default("1234567"),
    timeFrom: time("time_from"),
    timeTo: time("time_to"),
    dateFrom: date("date_from", { mode: "string" }),
    dateTo: date("date_to", { mode: "string" }),
    /** `as_weekday`, `include` o `exclude`. */
    holidayMode: varchar("holiday_mode", { length: 30 }).notNull().default("as_weekday"),
    /** Vacía: la de la zona. */
    capacity: int("capacity"),
    /** Vacío: el de la zona. */
    turnoverMinutes: int("turnover_minutes"),
    position: int("position").notNull(),
    archivedAt: archivedColumn(),
    ...auditColumns(),
  },
  (table) => [index("slot_templates_zone_idx").on(table.zoneId, table.position)],
);

/**
 * Configuración de salto de un producto `timed_service` (A1, A12): la zona que ocupa, cuántas franjas
 * seguidas ("Horas"), cuántas personas por unidad, si pide el consentimiento, los minutos de llegada
 * anticipada y las edades. Una por producto.
 */
export const jumpProducts = mysqlTable(
  "jump_products",
  {
    id: primaryKeyColumn(),
    productId: idColumn("product_id")
      .notNull()
      .references(() => products.id),
    zoneId: idColumn("zone_id")
      .notNull()
      .references(() => zones.id),
    slotCount: int("slot_count").notNull().default(1),
    personsPerUnit: int("persons_per_unit").notNull().default(1),
    requiresConsent: boolean("requires_consent").notNull().default(true),
    arrivalMinutes: int("arrival_minutes").notNull(),
    minAge: int("min_age"),
    maxAge: int("max_age"),
    ...auditColumns(),
  },
  (table) => [
    uniqueIndex("jump_products_product_unique").on(table.productId),
    index("jump_products_zone_idx").on(table.zoneId),
  ],
);
