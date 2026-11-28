import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import { getEnv } from "../env";
import * as schema from "./schema";

/**
 * Crea una conexión (con su pool). Las fechas viajan siempre en UTC.
 * Los montos (`DECIMAL`) vuelven como texto, nunca como `number`.
 */
export function createDb(url: string) {
  const pool = mysql.createPool({
    uri: url,
    timezone: "Z",
    charset: "utf8mb4",
    connectionLimit: 10,
    decimalNumbers: false,
    dateStrings: false,
  });
  return { db: drizzle(pool, { schema, mode: "default" }), pool };
}

export type Database = ReturnType<typeof createDb>["db"];

const globalForDb = globalThis as unknown as { __familyJumpDb?: ReturnType<typeof createDb> };

function shared() {
  globalForDb.__familyJumpDb ??= createDb(getEnv().DATABASE_URL);
  return globalForDb.__familyJumpDb;
}

/** Conexión de la app (usuario restringido). Una sola por proceso. */
export function getDb(): Database {
  return shared().db;
}

/** El pool de la conexión de la app, para consultas directas (control de salud, tareas). */
export function getPool() {
  return shared().pool;
}
