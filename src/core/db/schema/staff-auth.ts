import {
  bigint,
  index,
  json,
  mysqlTable,
  text,
  uniqueIndex,
  varchar,
  int,
} from "drizzle-orm/mysql-core";
import { auditColumns, dateTimeColumn, idColumn, primaryKeyColumn } from "../columns";
import { users } from "./auth";
import { locations } from "./locations";
import { staffMembers } from "./staff";

/**
 * Puestos del local (dispositivos enrolados): el "usuario genérico del local". Cada uno tiene una
 * credencial propia, de larga duración, que el navegador no puede leer; no hay una contraseña
 * compartida del local. `created_by` es quien lo enroló y `updated_by`, quien lo modificó.
 */
export const enrolledDevices = mysqlTable(
  "enrolled_devices",
  {
    id: primaryKeyColumn(),
    locationId: idColumn("location_id")
      .notNull()
      .references(() => locations.id),
    name: varchar("name", { length: 80 }).notNull(),
    /** Hash de la credencial del dispositivo; la credencial en sí solo vive en su navegador. */
    tokenHash: varchar("token_hash", { length: 64 }).notNull(),
    lastUsedAt: dateTimeColumn("last_used_at"),
    failedAttempts: int("failed_attempts").notNull().default(0),
    lockedUntil: dateTimeColumn("locked_until"),
    revokedAt: dateTimeColumn("revoked_at"),
    revokedBy: idColumn("revoked_by"),
    ...auditColumns(),
  },
  (table) => [uniqueIndex("enrolled_devices_token_hash_unique").on(table.tokenHash)],
);

/** Sesiones del personal: con contraseña (`password`) o de un operador con PIN en un puesto (`pin`). Tabla técnica. */
export const staffSessions = mysqlTable(
  "staff_sessions",
  {
    id: primaryKeyColumn(),
    tokenHash: varchar("token_hash", { length: 64 }).notNull(),
    /** Nulo si es el superadmin. */
    staffMemberId: idColumn("staff_member_id").references(() => staffMembers.id),
    /** Nulo si es con PIN. */
    userId: idColumn("user_id").references(() => users.id),
    method: varchar("method", { length: 20 }).notNull(),
    deviceId: idColumn("device_id").references(() => enrolledDevices.id),
    ip: varchar("ip", { length: 64 }),
    userAgent: varchar("user_agent", { length: 500 }),
    lastActivityAt: dateTimeColumn("last_activity_at").notNull(),
    expiresAt: dateTimeColumn("expires_at").notNull(),
    endedAt: dateTimeColumn("ended_at"),
    createdAt: dateTimeColumn("created_at")
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    uniqueIndex("staff_sessions_token_hash_unique").on(table.tokenHash),
    index("staff_sessions_staff_idx").on(table.staffMemberId),
    index("staff_sessions_device_idx").on(table.deviceId),
  ],
);

/**
 * Aprobaciones de UN solo uso (2 minutos), atadas a una acción, a sus datos y a un puesto: sirven
 * para "PIN en el momento" (`confirm`) y para "autorización en el momento" de otra persona
 * (`authorize`). Tabla técnica.
 */
export const actionApprovals = mysqlTable(
  "action_approvals",
  {
    id: primaryKeyColumn(),
    tokenHash: varchar("token_hash", { length: 64 }).notNull(),
    action: varchar("action", { length: 80 }).notNull(),
    payloadHash: varchar("payload_hash", { length: 64 }).notNull(),
    /** `confirm` (la misma persona confirma con su PIN) o `authorize` (otra persona autoriza). */
    kind: varchar("kind", { length: 20 }).notNull(),
    operatorStaffMemberId: idColumn("operator_staff_member_id"),
    approverStaffMemberId: idColumn("approver_staff_member_id").notNull(),
    deviceId: idColumn("device_id"),
    expiresAt: dateTimeColumn("expires_at").notNull(),
    usedAt: dateTimeColumn("used_at"),
    createdAt: dateTimeColumn("created_at")
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [uniqueIndex("action_approvals_token_hash_unique").on(table.tokenHash)],
);

/** Segundo factor por aplicación de códigos (no depende del email). Tabla de la librería de ingreso: lleva sus fechas. */
export const twoFactors = mysqlTable(
  "two_factors",
  {
    id: primaryKeyColumn(),
    userId: idColumn("user_id")
      .notNull()
      .references(() => users.id),
    /** Secreto cifrado con la clave propia de la instancia. */
    secretEncrypted: text("secret_encrypted").notNull(),
    /** Último paso de tiempo aceptado: un código no se puede reutilizar. */
    lastUsedStep: bigint("last_used_step", { mode: "number" }),
    /** Nulo hasta que la persona confirma con un primer código. */
    enabledAt: dateTimeColumn("enabled_at"),
    /** Hashes de los códigos de respaldo que todavía no se usaron. */
    backupCodeHashes: json("backup_code_hashes").$type<string[]>().notNull(),
    createdAt: dateTimeColumn("created_at")
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: dateTimeColumn("updated_at")
      .notNull()
      .$defaultFn(() => new Date())
      .$onUpdateFn(() => new Date()),
  },
  (table) => [uniqueIndex("two_factors_user_id_unique").on(table.userId)],
);
