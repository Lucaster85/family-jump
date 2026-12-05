import { SEED_BUSINESS_UNITS } from "../../src/core/catalog/fixed-ids";
import { createDb } from "../../src/core/db/client";
import { parseTestDatabaseUrl } from "./test-database";

/** Conexión a la base de pruebas (una por archivo de pruebas). */
export function createTestDb() {
  const { url } = parseTestDatabaseUrl(process.env.TEST_DATABASE_URL);
  return createDb(url);
}

type TestDb = ReturnType<typeof createTestDb>;

/**
 * Los roles iniciales vienen de una migración (datos del sistema): se conservan entre pruebas y se
 * devuelven a su estado original. Todo lo demás se vacía. Mantener igual a drizzle/0009_seed_roles.sql.
 */
export const SEED_ROLES = [
  {
    key: "admin",
    name: "Admin (dueño)",
    description: "Todo lo del negocio",
    level: 90,
    isSystem: true,
  },
  {
    key: "manager",
    name: "Encargado",
    description: "Opera, autoriza y ve los reportes del turno",
    level: 70,
    isSystem: true,
  },
  {
    key: "reception",
    name: "Recepción",
    description: "Reservas, check-in y cobro del salto",
    level: 30,
    isSystem: false,
  },
  {
    key: "content_editor",
    name: "Editor de contenidos",
    description: "Web y medios",
    level: 30,
    isSystem: false,
  },
  {
    key: "cashier",
    name: "Caja de gastronomía",
    description: "Cobro de mesas (entrega 2)",
    level: 30,
    isSystem: false,
  },
  {
    key: "waiter",
    name: "Mozo",
    description: "Mesas y pedidos (entrega 2)",
    level: 20,
    isSystem: false,
  },
  {
    key: "kitchen",
    name: "Cocina y barra",
    description: "Solo sus comandas (entrega 2)",
    level: 10,
    isSystem: false,
  },
] as const;

/**
 * Los cuatro textos legales fijos vienen de una migración (drizzle/0023_seed_legal_documents.sql):
 * se conservan entre pruebas y se devuelven a su estado original. Sus versiones sí se vacían.
 */
export const SEED_LEGAL_DOCUMENTS = [
  { kind: "jump_waiver", name: "Deslinde de responsabilidad para saltar", validityDays: 365 },
  { kind: "group_waiver", name: "Deslinde para grupos y contingentes", validityDays: null },
  { kind: "web_terms", name: "Términos y condiciones de la web", validityDays: null },
  { kind: "privacy", name: "Política de privacidad", validityDays: null },
] as const;

/** Vacía todas las tablas del esquema (menos la de migraciones). Se llama entre pruebas. */
export async function truncateAll({ pool }: TestDb): Promise<void> {
  const connection = await pool.getConnection();
  try {
    const [rows] = await connection.query(
      "SELECT table_name AS name FROM information_schema.tables " +
        "WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE' AND table_name <> '__drizzle_migrations'",
    );
    await connection.query("SET FOREIGN_KEY_CHECKS = 0");
    for (const row of rows as { name: string }[]) {
      if (["roles", "legal_documents", "business_units"].includes(row.name)) continue;
      await connection.query(`TRUNCATE TABLE \`${row.name}\``);
    }
    // Roles: se borran los que creó una prueba y se restauran los iniciales.
    const keys = SEED_ROLES.map((role) => role.key);
    await connection.query("DELETE FROM `roles` WHERE `key` NOT IN (?)", [keys]);
    for (const role of SEED_ROLES) {
      await connection.query(
        "UPDATE `roles` SET `name` = ?, `description` = ?, `level` = ?, `is_system` = ?, `archived_at` = NULL, `created_by` = NULL, `updated_by` = NULL WHERE `key` = ?",
        [role.name, role.description, role.level, role.isSystem ? 1 : 0, role.key],
      );
    }
    for (const document of SEED_LEGAL_DOCUMENTS) {
      await connection.query(
        "UPDATE `legal_documents` SET `name` = ?, `validity_days` = ?, `created_by` = NULL, `updated_by` = NULL WHERE `kind` = ?",
        [document.name, document.validityDays, document.kind],
      );
    }
    // Unidades de negocio (drizzle/0028_seed_business_units.sql): se borran las que creó una prueba y se
    // restauran las cuatro iniciales.
    const unitIds = SEED_BUSINESS_UNITS.map((unit) => unit.id);
    await connection.query("DELETE FROM `business_units` WHERE `id` NOT IN (?)", [unitIds]);
    for (const unit of SEED_BUSINESS_UNITS) {
      await connection.query(
        "UPDATE `business_units` SET `name` = ?, `position` = ?, `archived_at` = NULL, `created_by` = NULL, `updated_by` = NULL WHERE `id` = ?",
        [unit.name, unit.position, unit.id],
      );
    }
    await connection.query("SET FOREIGN_KEY_CHECKS = 1");
  } finally {
    connection.release();
  }
}
