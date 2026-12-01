import path from "node:path";
import { defineConfig } from "vitest/config";

// Dos proyectos:
// - unit: no toca la base. Pruebas junto al código (src/**/*.test.ts) y estructurales (tests/structure).
// - integration: contra una MySQL real (tests/integration). La base de pruebas se arma corriendo
//   TODAS las migraciones (tests/helpers/global-setup.ts), igual que en producción.
export default defineConfig(() => {
  try {
    process.loadEnvFile(); // .env local (en CI no existe y las variables vienen del flujo)
  } catch {}
  const testDatabaseUrl = process.env.TEST_DATABASE_URL ?? "";
  const testAdminUrl = process.env.TEST_ADMIN_DATABASE_URL ?? "";

  return {
    resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
    test: {
      projects: [
        {
          extends: true,
          test: {
            name: "unit",
            include: ["src/**/*.test.{ts,tsx}", "tests/structure/**/*.test.ts"],
            environment: "node",
            setupFiles: ["tests/helpers/dom-setup.ts"],
          },
        },
        {
          extends: true,
          test: {
            name: "integration",
            include: ["tests/integration/**/*.test.ts"],
            environment: "node",
            globalSetup: ["tests/helpers/global-setup.ts"],
            // Sin caché de contenido: cada prueba lee la base como quedó (las de la caché la prenden ellas).
            setupFiles: ["tests/helpers/integration-setup.ts"],
            fileParallelism: false,
            testTimeout: 20_000,
            hookTimeout: 60_000,
            env: {
              TEST_DATABASE_URL: testDatabaseUrl,
              TEST_ADMIN_DATABASE_URL: testAdminUrl,
              APP_ENV: "test",
              APP_URL: "http://localhost:3000",
              DATABASE_URL: testDatabaseUrl,
              MIGRATION_DATABASE_URL: testDatabaseUrl,
              BETTER_AUTH_SECRET: "una-clave-de-pruebas-de-al-menos-32-caracteres",
              STAFF_SESSION_SECRET: "otra-clave-de-pruebas-del-personal-32-caracteres",
            },
          },
        },
      ],
    },
  };
});
