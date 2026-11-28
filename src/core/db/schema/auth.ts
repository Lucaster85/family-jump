import { boolean, index, mysqlTable, text, uniqueIndex, varchar } from "drizzle-orm/mysql-core";
import { dateTimeColumn, idColumn, primaryKeyColumn } from "../columns";

/**
 * Tablas de la librería de ingreso (Better Auth), para las cuentas de CLIENTES y del superadmin.
 * Están en la lista de excepciones de auditoría: llevan sus propias fechas. Los nombres de las
 * propiedades son los que la librería espera; las columnas, en snake_case.
 */
const timestamps = () => ({
  createdAt: dateTimeColumn("created_at")
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: dateTimeColumn("updated_at")
    .notNull()
    .$defaultFn(() => new Date())
    .$onUpdateFn(() => new Date()),
});

export const users = mysqlTable(
  "users",
  {
    id: primaryKeyColumn(),
    name: varchar("name", { length: 150 }).notNull(),
    email: varchar("email", { length: 190 }).notNull(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    /** Solo se fija por el script de arranque; NUNCA desde un formulario. */
    isSuperadmin: boolean("is_superadmin").notNull().default(false),
    /** `active` o `disabled`. */
    status: varchar("status", { length: 30 }).notNull().default("active"),
    /** Solo el superadmin: tiene que cambiar la contraseña de las variables de entorno en su primer ingreso (D13). */
    mustChangePassword: boolean("must_change_password").notNull().default(false),
    ...timestamps(),
  },
  (table) => [uniqueIndex("users_email_unique").on(table.email)],
);

export const sessions = mysqlTable(
  "sessions",
  {
    id: primaryKeyColumn(),
    token: varchar("token", { length: 255 }).notNull(),
    expiresAt: dateTimeColumn("expires_at").notNull(),
    ipAddress: varchar("ip_address", { length: 64 }),
    userAgent: varchar("user_agent", { length: 500 }),
    userId: idColumn("user_id")
      .notNull()
      .references(() => users.id),
    ...timestamps(),
  },
  (table) => [
    uniqueIndex("sessions_token_unique").on(table.token),
    index("sessions_user_id_idx").on(table.userId),
  ],
);

export const accounts = mysqlTable(
  "accounts",
  {
    id: primaryKeyColumn(),
    accountId: varchar("account_id", { length: 255 }).notNull(),
    providerId: varchar("provider_id", { length: 60 }).notNull(),
    userId: idColumn("user_id")
      .notNull()
      .references(() => users.id),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: dateTimeColumn("access_token_expires_at"),
    refreshTokenExpiresAt: dateTimeColumn("refresh_token_expires_at"),
    scope: text("scope"),
    /** Hash de la contraseña (cuentas con email y contraseña). */
    password: text("password"),
    ...timestamps(),
  },
  (table) => [index("accounts_user_id_idx").on(table.userId)],
);

export const verifications = mysqlTable(
  "verifications",
  {
    id: primaryKeyColumn(),
    identifier: varchar("identifier", { length: 255 }).notNull(),
    value: text("value").notNull(),
    expiresAt: dateTimeColumn("expires_at").notNull(),
    ...timestamps(),
  },
  (table) => [index("verifications_identifier_idx").on(table.identifier)],
);
