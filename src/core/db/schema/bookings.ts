import {
  boolean,
  date,
  index,
  int,
  json,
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
import { customers, organizations, participants } from "./customers";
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

/**
 * Reservas (paso RS4): quién viene, cuándo y a qué zona (operación, no dinero; `NO_DELETE_TABLES`). Sus
 * ventas apuntan a ella. Estados de la etapa 4: `pending_payment` (web, retenida hasta `held_until`),
 * `confirmed` (lugar asegurado; si está pagada lo dice el saldo), `cancelled` y `expired`.
 */
export const bookings = mysqlTable(
  "bookings",
  {
    id: primaryKeyColumn(),
    /** Código público de 8 caracteres, sin caracteres ambiguos (A15). */
    code: varchar("code", { length: 10 }).notNull(),
    locationId: idColumn("location_id")
      .notNull()
      .references(() => locations.id),
    /** Vacío: "Sin datos" (solo recepción). */
    customerId: idColumn("customer_id").references(() => customers.id),
    organizationId: idColumn("organization_id").references(() => organizations.id),
    /** `web`, `reception` o `phone`. */
    channel: varchar("channel", { length: 30 }).notNull(),
    status: varchar("status", { length: 30 }).notNull(),
    heldUntil: dateTimeColumn("held_until"),
    /** Inicio de la visita. */
    startsAt: dateTimeColumn("starts_at").notNull(),
    businessDate: date("business_date", { mode: "string" }).notNull(),
    /** Personas que ocupan aforo. */
    persons: int("persons").notNull(),
    /** La foto del cálculo de una reserva web retenida (validada con Zod). */
    quoteSnapshot: json("quote_snapshot"),
    /** Internas: nunca en la web. */
    notes: varchar("notes", { length: 500 }),
    cancelledAt: dateTimeColumn("cancelled_at"),
    cancelReason: varchar("cancel_reason", { length: 200 }),
    expiredAt: dateTimeColumn("expired_at"),
    reprogramCount: int("reprogram_count").notNull().default(0),
    customerReprogramCount: int("customer_reprogram_count").notNull().default(0),
    ...auditColumns(),
  },
  (table) => [
    uniqueIndex("bookings_code_unique").on(table.code),
    index("bookings_location_date_idx").on(table.locationId, table.businessDate),
    index("bookings_customer_start_idx").on(table.customerId, table.startsAt),
    index("bookings_status_held_idx").on(table.status, table.heldUntil),
    index("bookings_organization_idx").on(table.organizationId),
  ],
);

/** Cada turno reservado de una reserva: un producto que ocupa aforo en una zona. */
export const bookingItems = mysqlTable(
  "booking_items",
  {
    id: primaryKeyColumn(),
    bookingId: idColumn("booking_id")
      .notNull()
      .references(() => bookings.id),
    productId: idColumn("product_id")
      .notNull()
      .references(() => products.id),
    zoneId: idColumn("zone_id")
      .notNull()
      .references(() => zones.id),
    startsAt: dateTimeColumn("starts_at").notNull(),
    endsAt: dateTimeColumn("ends_at").notNull(),
    slotCount: int("slot_count").notNull(),
    persons: int("persons").notNull(),
    /** `active` o `cancelled`. */
    status: varchar("status", { length: 30 }).notNull().default("active"),
    ...auditColumns(),
  },
  (table) => [
    index("booking_items_booking_idx").on(table.bookingId),
    index("booking_items_zone_start_idx").on(table.zoneId, table.startsAt),
    index("booking_items_product_idx").on(table.productId),
  ],
);

/** Cuánto ocupa cada ítem de cada franja. Lo escribe **solo** `src/core/bookings/capacity.ts`. */
export const bookingSlotAllocations = mysqlTable(
  "booking_slot_allocations",
  {
    id: primaryKeyColumn(),
    bookingItemId: idColumn("booking_item_id")
      .notNull()
      .references(() => bookingItems.id),
    timeSlotId: idColumn("time_slot_id")
      .notNull()
      .references(() => timeSlots.id),
    persons: int("persons").notNull(),
    ...auditColumns(),
  },
  (table) => [
    uniqueIndex("booking_slot_allocations_unique").on(table.bookingItemId, table.timeSlotId),
    index("booking_slot_allocations_slot_idx").on(table.timeSlotId),
  ],
);

/** Quién salta, nombrado (el bloque A suma los anónimos, el check-in y la firma usada). */
export const bookingParticipants = mysqlTable(
  "booking_participants",
  {
    id: primaryKeyColumn(),
    bookingId: idColumn("booking_id")
      .notNull()
      .references(() => bookings.id),
    participantId: idColumn("participant_id")
      .notNull()
      .references(() => participants.id),
    ...auditColumns(),
  },
  (table) => [
    uniqueIndex("booking_participants_unique").on(table.bookingId, table.participantId),
    index("booking_participants_participant_idx").on(table.participantId),
  ],
);
