import setup from "./global-setup";

// Las pruebas de punta a punta usan la misma base de pruebas que las de integración:
// se recrea desde cero y se le aplican todas las migraciones.
export default async function e2eSetup() {
  try {
    process.loadEnvFile();
  } catch {}
  await setup();
}
