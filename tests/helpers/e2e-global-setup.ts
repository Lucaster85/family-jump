import { rmSync } from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import { ensureSuperadmin } from "../../src/core/auth";
import { locations } from "../../src/core/db/schema";
import { newId } from "../../src/core/ids";
import { setSetting } from "../../src/core/settings";
import { applyPermissionDefaults } from "../../src/core/staff";
import setup from "./global-setup";
import { parseTestDatabaseUrl } from "./test-database";

export const E2E_SUPERADMIN = {
  email: "superadmin-e2e@ejemplo.com",
  password: "clave-superadmin-e2e-1234",
};
export const E2E_LOCATION_NAME = "Sede E2E";

// Las pruebas de punta a punta usan la misma base de pruebas que las de integración: se recrea desde
// cero con todas las migraciones y se le cargan los datos iniciales que el sistema arma al arrancar
// (permisos por defecto y superadmin) más una sede.
/** Sesión del superadmin compartida entre los archivos de una corrida (ver `loginAsSuperadmin`). */
export const SUPERADMIN_STATE_DIR = path.join(process.cwd(), "test-results", ".e2e-state");

export default async function e2eSetup() {
  // La sesión del superadmin de una corrida anterior no sirve: la base se recrea.
  rmSync(SUPERADMIN_STATE_DIR, { recursive: true, force: true });
  try {
    process.loadEnvFile();
  } catch {}
  await setup();

  const { url } = parseTestDatabaseUrl(process.env.TEST_DATABASE_URL);
  const connection = await mysql.createConnection({ uri: url, timezone: "Z" });
  try {
    const db = drizzle(connection) as never;
    await applyPermissionDefaults(db);
    await ensureSuperadmin(db, {
      SUPERADMIN_EMAIL: E2E_SUPERADMIN.email,
      SUPERADMIN_PASSWORD: E2E_SUPERADMIN.password,
    });
    // Módulos prendidos: la web (preguntas frecuentes), consentimientos (textos legales y firmas), grupos
    // y, desde la etapa 4, reservas.
    await setSetting("platform.modules", ["cms", "consents", "groups", "bookings"], "e2e", db);
    await (db as ReturnType<typeof drizzle>)
      .insert(locations)
      .values({ id: newId(), name: E2E_LOCATION_NAME });
  } finally {
    await connection.end();
  }
}
