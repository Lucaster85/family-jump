import { defineConfig, devices } from "@playwright/test";

// Pruebas de punta a punta. Corren contra la app CONSTRUIDA (`next build` + `next start`), con la
// base de pruebas (se recrea corriendo todas las migraciones) y proveedores de prueba.
// Proyecto principal: celular. Además, escritorio.
try {
  process.loadEnvFile(); // .env local (en CI las variables vienen del flujo)
} catch {}

// Las claves de las pruebas se comparten con los procesos de prueba (para leer el segundo factor de la base).
process.env.STAFF_SESSION_SECRET = "otra-clave-e2e-del-personal-de-al-menos-32-caracteres";

// El puerto se puede cambiar (E2E_PORT) si otro proceso ya usa el 3100: así las pruebas no reutilizan por error un servidor de desarrollo.
const PORT = Number(process.env.E2E_PORT ?? 3100);
const testDatabaseUrl = process.env.TEST_DATABASE_URL ?? "";

export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/helpers/e2e-global-setup.ts",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    // Celular: 360 px de ancho, el tamaño de diseño del proyecto.
    {
      name: "mobile",
      use: { ...devices["Pixel 7"], viewport: { width: 360, height: 780 } },
    },
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
    },
  ],
  webServer: {
    command: `npm run build && npm run start -- -p ${PORT}`,
    // No usa /api/health: ese control exige la base al día, y la base de pruebas se arma recién en globalSetup.
    url: `http://localhost:${PORT}/ingresar`,
    timeout: 300_000,
    reuseExistingServer: !process.env.CI,
    env: {
      APP_ENV: "local",
      APP_URL: `http://localhost:${PORT}`,
      DATABASE_URL: testDatabaseUrl,
      MIGRATION_DATABASE_URL: testDatabaseUrl,
      TEST_DATABASE_URL: testDatabaseUrl,
      EMAIL_PROVIDER: "none",
      // Etapa 4: la reserva web con el pago simulado (solo local y test).
      PAYMENT_PROVIDER: "fake",
      // Las pruebas no usan servicios reales aunque el .env local los tenga configurados.
      GOOGLE_CLIENT_ID: "",
      GOOGLE_CLIENT_SECRET: "",
      RESEND_API_KEY: "",
      EMAIL_FROM: "",
      R2_ENDPOINT: "",
      R2_ACCESS_KEY_ID: "",
      R2_SECRET_ACCESS_KEY: "",
      R2_PUBLIC_BUCKET: "",
      R2_PUBLIC_BASE_URL: "",
      R2_PRIVATE_BUCKET: "",
      SENTRY_DSN: "",
      BETTER_AUTH_SECRET: "una-clave-de-pruebas-e2e-de-al-menos-32-caracteres",
      STAFF_SESSION_SECRET: "otra-clave-e2e-del-personal-de-al-menos-32-caracteres",
      SUPERADMIN_EMAIL: "superadmin-e2e@ejemplo.com",
      SUPERADMIN_PASSWORD: "clave-superadmin-e2e-1234",
    },
  },
});
