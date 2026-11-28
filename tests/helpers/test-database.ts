/**
 * Utilidades para las pruebas de integración. Solo se usan desde `tests/`.
 * Nunca apuntan a una base que no termine en `_test`: así una prueba no puede tocar datos reales.
 */
export class TestDatabaseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TestDatabaseError";
  }
}

export interface ParsedTestDatabase {
  /** Conexión al servidor, sin elegir base (para crear y borrar la de pruebas). */
  serverUrl: string;
  /** Conexión a la base de pruebas. */
  url: string;
  name: string;
}

/** Valida la dirección de la base de pruebas y la parte en servidor + nombre. */
export function parseTestDatabaseUrl(rawUrl: string | undefined): ParsedTestDatabase {
  if (!rawUrl) {
    throw new TestDatabaseError(
      "Falta TEST_DATABASE_URL. Definila en .env (ver .env.example): una base cuyo nombre termine en _test.",
    );
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new TestDatabaseError("TEST_DATABASE_URL no es una dirección válida.");
  }
  const name = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  if (!/^[A-Za-z0-9_]+_test$/.test(name)) {
    throw new TestDatabaseError(
      `La base de pruebas debe llamarse algo_test (se recibió "${name}"). Se rechaza para no tocar datos reales.`,
    );
  }
  const server = new URL(rawUrl);
  server.pathname = "/";
  return { serverUrl: server.toString(), url: rawUrl, name };
}
