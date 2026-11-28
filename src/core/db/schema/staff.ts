import {
  boolean,
  decimal,
  index,
  int,
  mysqlTable,
  primaryKey,
  text,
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
import { locations } from "./locations";
import { users } from "./auth";

/** Roles (P14). Se buscan SIEMPRE por `key`, nunca por nombre. Los de sistema no se borran ni cambian de nivel. */
export const roles = mysqlTable(
  "roles",
  {
    id: primaryKeyColumn(),
    /** Identificador estable e inmutable (`admin`, `manager`…). */
    key: varchar("key", { length: 40 }).notNull(),
    name: varchar("name", { length: 80 }).notNull(),
    description: text("description"),
    /** De 1 a 100: solo se gestionan roles y personas de nivel MENOR al propio. */
    level: int("level").notNull(),
    isSystem: boolean("is_system").notNull().default(false),
    archivedAt: archivedColumn(),
    ...auditColumns(),
  },
  (table) => [uniqueIndex("roles_key_unique").on(table.key)],
);

/** Permisos de cada rol; en los que llevan valor (un tope), `value`. */
export const rolePermissions = mysqlTable(
  "role_permissions",
  {
    id: primaryKeyColumn(),
    roleId: idColumn("role_id")
      .notNull()
      .references(() => roles.id),
    permission: varchar("permission", { length: 80 }).notNull(),
    value: decimal("value", { precision: 12, scale: 2 }),
    ...auditColumns(),
  },
  (table) => [
    uniqueIndex("role_permissions_role_permission_unique").on(table.roleId, table.permission),
  ],
);

/** Personas del personal. El PIN y su bloqueo se usan desde P15. */
export const staffMembers = mysqlTable(
  "staff_members",
  {
    id: primaryKeyColumn(),
    /** Usuario de ingreso (si entra con usuario y contraseña); nulo si opera solo con PIN. */
    userId: idColumn("user_id").references(() => users.id),
    firstName: varchar("first_name", { length: 80 }).notNull(),
    lastName: varchar("last_name", { length: 80 }).notNull(),
    /** Es su nombre de usuario; no hace falta que reciba correo (U6). */
    email: varchar("email", { length: 190 }),
    phone: varchar("phone", { length: 40 }),
    roleId: idColumn("role_id")
      .notNull()
      .references(() => roles.id),
    pinHash: varchar("pin_hash", { length: 255 }),
    pinFailedAttempts: int("pin_failed_attempts").notNull().default(0),
    pinLockedUntil: dateTimeColumn("pin_locked_until"),
    /** Se prende al dar de alta con contraseña temporal o al reiniciarla: tiene que cambiarla en el primer ingreso. */
    mustChangePassword: boolean("must_change_password").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    archivedAt: archivedColumn(),
    ...auditColumns(),
  },
  (table) => [
    uniqueIndex("staff_members_user_id_unique").on(table.userId),
    index("staff_members_role_id_idx").on(table.roleId),
  ],
);

/** Permisos extra de una persona: solo suman, llevan motivo obligatorio y NO vencen. */
export const staffPermissionGrants = mysqlTable(
  "staff_permission_grants",
  {
    id: primaryKeyColumn(),
    staffMemberId: idColumn("staff_member_id")
      .notNull()
      .references(() => staffMembers.id),
    permission: varchar("permission", { length: 80 }).notNull(),
    value: decimal("value", { precision: 12, scale: 2 }),
    reason: varchar("reason", { length: 255 }).notNull(),
    // Quién lo dio es `created_by` (la columna de auditoría estándar).
    ...auditColumns(),
  },
  (table) => [
    uniqueIndex("staff_permission_grants_member_permission_unique").on(
      table.staffMemberId,
      table.permission,
    ),
  ],
);

/** Sedes donde trabaja cada persona. */
export const staffMemberLocations = mysqlTable(
  "staff_member_locations",
  {
    staffMemberId: idColumn("staff_member_id")
      .notNull()
      .references(() => staffMembers.id),
    locationId: idColumn("location_id")
      .notNull()
      .references(() => locations.id),
    ...auditColumns(),
  },
  (table) => [
    primaryKey({ columns: [table.staffMemberId, table.locationId] }),
    index("staff_member_locations_location_idx").on(table.locationId),
  ],
);

/**
 * Permisos del catálogo cuyos valores por defecto ya se asignaron a sus roles. Así se asignan UNA
 * sola vez: si el cliente después los saca, no vuelven. Tabla técnica.
 */
export const permissionDefaultsApplied = mysqlTable("permission_defaults_applied", {
  permission: varchar("permission", { length: 80 }).primaryKey(),
  appliedAt: dateTimeColumn("applied_at").notNull(),
});
