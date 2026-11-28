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
import { archivedColumn, auditColumns, idColumn, primaryKeyColumn } from "../columns";

/** Sedes del negocio (P13). Un negocio puede tener una o varias. */
export const locations = mysqlTable("locations", {
  id: primaryKeyColumn(),
  name: varchar("name", { length: 120 }).notNull(),
  address: varchar("address", { length: 255 }),
  phone: varchar("phone", { length: 40 }),
  /** Zona horaria de la sede: define la fecha de negocio de un instante. */
  timezone: varchar("timezone", { length: 60 }).notNull().default("America/Argentina/Buenos_Aires"),
  latitude: decimal("latitude", { precision: 9, scale: 6 }),
  longitude: decimal("longitude", { precision: 9, scale: 6 }),
  isActive: boolean("is_active").notNull().default(true),
  archivedAt: archivedColumn(),
  ...auditColumns(),
});

/**
 * Horario habitual por sede y día de la semana (1 = lunes … 7 = domingo). Puede haber más de un tramo
 * por día. **Un día sin filas está cerrado.**
 */
export const businessHours = mysqlTable(
  "business_hours",
  {
    id: primaryKeyColumn(),
    locationId: idColumn("location_id")
      .notNull()
      .references(() => locations.id),
    weekday: int("weekday").notNull(),
    opensAt: time("opens_at").notNull(),
    closesAt: time("closes_at").notNull(),
    ...auditColumns(),
  },
  (table) => [index("business_hours_location_weekday_idx").on(table.locationId, table.weekday)],
);

/** Registro de feriados (U3, como conmomet): vale para toda la instalación. Sin fechas cargadas por el código (D8). */
export const holidays = mysqlTable(
  "holidays",
  {
    id: primaryKeyColumn(),
    date: date("date", { mode: "string" }).notNull(),
    name: varchar("name", { length: 100 }).notNull(),
    ...auditColumns(),
  },
  (table) => [uniqueIndex("holidays_date_unique").on(table.date)],
);

/** Horario de un día puntual, por sede: cerrado u horario especial. Único por sede y fecha. */
export const calendarExceptions = mysqlTable(
  "calendar_exceptions",
  {
    id: primaryKeyColumn(),
    locationId: idColumn("location_id")
      .notNull()
      .references(() => locations.id),
    date: date("date", { mode: "string" }).notNull(),
    /** `closed` o `special_hours`. */
    type: varchar("type", { length: 30 }).notNull(),
    opensAt: time("opens_at"),
    closesAt: time("closes_at"),
    description: varchar("description", { length: 255 }),
    ...auditColumns(),
  },
  (table) => [
    uniqueIndex("calendar_exceptions_location_date_unique").on(table.locationId, table.date),
  ],
);
