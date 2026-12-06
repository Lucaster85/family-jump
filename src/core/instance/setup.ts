import { randomBytes } from "node:crypto";
import path from "node:path";
import { and, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import mysql from "mysql2/promise";
import { audit } from "../audit";
import type { Database } from "../db/client";
import { locations } from "../db/schema";
import { withTransaction } from "../db/transaction";
import { MODULE_KEYS, type ModuleKey } from "../modules/modules";
import { createSettingsService } from "../settings/service";
import { applyPermissionDefaults } from "../staff/permissions";
import { newId } from "../ids";

/** Variables que tiene que tener cualquier instalación (docs/etapas/etapa-0-base.md, sección 7). */
export const REQUIRED_VARIABLES = [
  "APP_ENV",
  "APP_URL",
  "DATABASE_URL",
  "MIGRATION_DATABASE_URL",
  "BETTER_AUTH_SECRET",
  "STAFF_SESSION_SECRET",
  "SUPERADMIN_EMAIL",
  "SUPERADMIN_PASSWORD",
] as const;

/** Las claves de sesión que se generan por instalación (cada instancia tiene las suyas). */
export const GENERATED_SECRETS = ["BETTER_AUTH_SECRET", "STAFF_SESSION_SECRET"] as const;

export interface VariableCheck {
  missing: string[];
  /** Cuáles de las claves propias de la instancia todavía no están (el script las genera y las muestra una vez). */
  secretsToGenerate: string[];
}

/**
 * Paso 1: comprueba que estén todas las variables. Las claves de sesión que falten no son un error:
 * el paso 2 las genera. El superadmin NO lo crea el script (lo crea la app al arrancar): solo se
 * comprueba que estén `SUPERADMIN_EMAIL` y `SUPERADMIN_PASSWORD`.
 */
export function checkVariables(env: Record<string, string | undefined>): VariableCheck {
  const generated = new Set<string>(GENERATED_SECRETS);
  const missing = REQUIRED_VARIABLES.filter((name) => !env[name] && !generated.has(name));
  const secretsToGenerate = GENERATED_SECRETS.filter(
    (name) => !env[name] || (env[name] as string).length < 32,
  );
  return { missing, secretsToGenerate };
}

/** Paso 2: claves propias de la instancia (48 bytes al azar). Se muestran una sola vez; nunca se escriben en el repositorio. */
export function generateInstanceSecrets(
  names: readonly string[] = GENERATED_SECRETS,
): Record<string, string> {
  return Object.fromEntries(names.map((name) => [name, randomBytes(48).toString("base64")]));
}

/** Paso 3: corre las migraciones con el usuario dueño del esquema. Se puede repetir sin duplicar nada. */
export async function runMigrations(
  ownerUrl: string,
  migrationsFolder = path.join(process.cwd(), "drizzle"),
): Promise<void> {
  const connection = await mysql.createConnection({
    uri: ownerUrl,
    timezone: "Z",
    charset: "utf8mb4",
  });
  try {
    await migrate(drizzle(connection), { migrationsFolder });
  } finally {
    await connection.end();
  }
}

/**
 * Tablas del sistema que la app NO puede modificar ni borrar (D6): las de dinero y de auditoría. En
 * la etapa 0 es solo `audit_log`; cada etapa que suma una tabla de dinero la agrega acá.
 */
export const APPEND_ONLY_TABLES = [
  "audit_log",
  // Etapa 4 (RS3): el libro de ventas solo se agrega (punto 9 de 2.3 del plan de la etapa 4).
  "sales",
  "sale_items",
  "sale_discounts",
  // Etapa 4 (RS8): los cobros también solo se agregan.
  "payments",
] as const;

/**
 * Tablas de evidencia que NO se borran pero sí se modifican (K15 de la etapa 2): versiones de textos
 * legales, firmas, a quiénes cubren y el historial de opt-in. La tarea del PDF y la fusión de fichas
 * las tocan; lo firmado lo protege su huella. También el historial de precios de los productos (etapa
 * 3, R11). Cada paso que suma una la agrega acá.
 */
export const NO_DELETE_TABLES: readonly string[] = [
  "legal_document_versions",
  "consent_signatures",
  "consent_signature_participants",
  "marketing_consents",
  // Etapa 3 (CA2, R11): historial de precios de los productos.
  "product_price_history",
  // Etapa 4 (RS4): lo que cambia de estado sin ser dinero (la reserva y sus ítems).
  "bookings",
  "booking_items",
  // Etapa 4 (RS8): el intento de pago cambia de estado pero no es dinero.
  "payment_intents",
];

/** Permisos de la app sobre una tabla, según su lista. */
function privilegesFor(table: string): string {
  if ((APPEND_ONLY_TABLES as readonly string[]).includes(table)) return "SELECT, INSERT";
  if (NO_DELETE_TABLES.includes(table)) return "SELECT, INSERT, UPDATE";
  return "SELECT, INSERT, UPDATE, DELETE";
}

const IDENT = /^[A-Za-z0-9_$]+$/;
function ident(value: string): string {
  if (!IDENT.test(value)) throw new Error(`Nombre no permitido: "${value}"`);
  return `\`${value}\``;
}

export interface AppUserOptions {
  database: string;
  user: string;
  password: string;
  /** Desde dónde se conecta la app (`%` por defecto). */
  host?: string;
}

/**
 * Paso 4: crea el usuario de base de la app y le da sus permisos (D6): puede leer, insertar, modificar
 * y borrar, pero NO modificar ni borrar las tablas de dinero y de auditoría (solo leer y agregar).
 * Se puede repetir: el usuario se reutiliza y los permisos se vuelven a dejar como corresponde.
 */
export async function ensureAppDatabaseUser(
  admin: mysql.Connection,
  options: AppUserOptions,
): Promise<void> {
  const host = options.host ?? "%";
  const account = `${admin.escape(options.user)}@${admin.escape(host)}`;
  const database = ident(options.database);
  await admin.query(
    `CREATE USER IF NOT EXISTS ${account} IDENTIFIED BY ${admin.escape(options.password)}`,
  );
  await admin.query(`ALTER USER ${account} IDENTIFIED BY ${admin.escape(options.password)}`);
  await admin.query(`REVOKE ALL PRIVILEGES, GRANT OPTION FROM ${account}`);
  await admin.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ${database}.* TO ${account}`);
  const restricted = [...APPEND_ONLY_TABLES, ...NO_DELETE_TABLES];
  for (const table of restricted) {
    // Solo se puede revocar a nivel de tabla si el permiso se dio a nivel de tabla: por eso se
    // reparte el permiso por tabla en las restringidas, y a nivel de base para el resto.
    const revoke = (APPEND_ONLY_TABLES as readonly string[]).includes(table)
      ? "UPDATE, DELETE"
      : "DELETE";
    const failed = await admin
      .query(`REVOKE ${revoke} ON ${database}.${ident(table)} FROM ${account}`)
      .then(() => false)
      .catch(() => true);
    if (!failed) continue;
    // MySQL no revoca una parte de un permiso de nivel de base: se reparte tabla por tabla.
    const [rows] = await admin.query(
      "SELECT table_name AS name FROM information_schema.tables WHERE table_schema = ? AND table_type = 'BASE TABLE'",
      [options.database],
    );
    await admin.query(`REVOKE ALL PRIVILEGES ON ${database}.* FROM ${account}`);
    for (const row of rows as { name: string }[])
      await admin.query(
        `GRANT ${privilegesFor(row.name)} ON ${database}.${ident(row.name)} TO ${account}`,
      );
    break;
  }
  await admin.query("FLUSH PRIVILEGES");
}

export interface SeedOptions {
  /** Nombre de la sede inicial. */
  locationName: string;
  /** Nombre comercial del negocio (opcional). */
  businessName?: string;
  /** Módulos prendidos en esta instalación. */
  modules?: readonly string[];
}

export class SetupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SetupError";
  }
}

/**
 * Paso 6: datos iniciales. Una sede con el nombre indicado (solo si todavía no hay ninguna), el
 * nombre del negocio, los módulos prendidos y los permisos por defecto de los roles (los roles ya los
 * cargó la migración). Se puede repetir sin duplicar nada. NO crea el superadmin (lo crea la app al arrancar).
 */
export async function seedInstance(
  db: Database,
  options: SeedOptions,
): Promise<{ locationCreated: boolean; permissionsApplied: string[] }> {
  const modules = options.modules ?? [];
  const invalid = modules.filter((module) => !(MODULE_KEYS as readonly string[]).includes(module));
  if (invalid.length > 0)
    throw new SetupError(
      `Módulos que no existen: ${invalid.join(", ")}. Los válidos: ${MODULE_KEYS.join(", ")}.`,
    );
  if (!options.locationName.trim()) throw new SetupError("Falta el nombre de la sede.");

  const settings = createSettingsService(() => db);
  let locationCreated = false;

  await withTransaction(
    async (tx) => {
      const [existing] = await tx
        .select({ id: locations.id })
        .from(locations)
        .where(and(isNull(locations.archivedAt)))
        .limit(1);
      if (!existing) {
        const id = newId();
        await tx.insert(locations).values({ id, name: options.locationName.trim() });
        await audit(tx, {
          actor: { type: "system" },
          action: "instance.location_seeded",
          entityType: "location",
          entityId: id,
          after: { name: options.locationName.trim() },
        });
        locationCreated = true;
      }
      if (options.businessName?.trim())
        await settings.setSetting(
          "business.identity",
          { name: options.businessName.trim() },
          null,
          tx,
        );
      await settings.setSetting("platform.modules", [...new Set(modules)] as ModuleKey[], null, tx);
    },
    { db },
  );

  // Los roles ya los cargó la migración; acá se les asignan, una sola vez, los permisos por defecto.
  const permissionsApplied = await applyPermissionDefaults(db);
  return { locationCreated, permissionsApplied };
}
