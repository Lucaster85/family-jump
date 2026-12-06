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
import {
  archivedColumn,
  auditColumns,
  dateTimeColumn,
  idColumn,
  primaryKeyColumn,
} from "../columns";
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

/**
 * Franjas materializadas (paso RS2, U1 y U2): una por zona y por hora en punto, generadas desde el
 * horario de apertura y las reglas de aforo. `occupied` lo escribe **solo** `src/core/bookings/capacity.ts`;
 * `blocked_seats` sale de los bloqueos activos y se recalcula en la misma transacción que los cambia.
 */
export const timeSlots = mysqlTable(
  "time_slots",
  {
    id: primaryKeyColumn(),
    locationId: idColumn("location_id")
      .notNull()
      .references(() => locations.id),
    zoneId: idColumn("zone_id")
      .notNull()
      .references(() => zones.id),
    businessDate: date("business_date", { mode: "string" }).notNull(),
    startsAt: dateTimeColumn("starts_at").notNull(),
    endsAt: dateTimeColumn("ends_at").notNull(),
    turnoverMinutes: int("turnover_minutes").notNull(),
    capacity: int("capacity").notNull(),
    blockedSeats: int("blocked_seats").notNull().default(0),
    occupied: int("occupied").notNull().default(0),
    /** Quedó afuera del horario pero tiene reservas: no se vende (A5). */
    outsideHours: boolean("outside_hours").notNull().default(false),
    ...auditColumns(),
  },
  (table) => [
    uniqueIndex("time_slots_zone_start_unique").on(table.zoneId, table.startsAt),
    index("time_slots_location_date_idx").on(table.locationId, table.businessDate),
    index("time_slots_date_zone_idx").on(table.businessDate, table.zoneId),
  ],
);

/**
 * Bloqueos (A6): por sede, zona (vacía: todas), fechas y horas (vacías: todo el día). Con `seats`,
 * restan lugares; sin `seats`, **cierran**. Levantar un bloqueo es archivarlo.
 */
export const slotBlocks = mysqlTable(
  "slot_blocks",
  {
    id: primaryKeyColumn(),
    locationId: idColumn("location_id")
      .notNull()
      .references(() => locations.id),
    zoneId: idColumn("zone_id").references(() => zones.id),
    dateFrom: date("date_from", { mode: "string" }).notNull(),
    dateTo: date("date_to", { mode: "string" }).notNull(),
    timeFrom: time("time_from"),
    timeTo: time("time_to"),
    seats: int("seats"),
    reason: varchar("reason", { length: 120 }).notNull(),
    archivedAt: archivedColumn(),
    ...auditColumns(),
  },
  (table) => [
    index("slot_blocks_location_idx").on(table.locationId, table.dateFrom),
    index("slot_blocks_zone_idx").on(table.zoneId),
  ],
);
