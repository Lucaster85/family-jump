import { getTableConfig, type MySqlTable } from "drizzle-orm/mysql-core";
import { AUDIT_COLUMN_NAMES } from "./columns";

/**
 * Tablas que NO llevan las cuatro columnas de auditoría (U9), cada una con su motivo.
 * Agregar una tabla acá exige explicar por qué; la prueba estructural no deja que
 * una tabla nueva se escape de la regla sin figurar en esta lista.
 */
const LIBRARY = "Tabla de la librería de ingreso: lleva sus propias fechas.";
const TECHNICAL = "Tabla técnica: lleva sus propias fechas y, donde hace falta, su campo de actor.";

export const AUDIT_EXCEPTIONS: Readonly<Record<string, string>> = {
  users: LIBRARY,
  sessions: LIBRARY,
  accounts: LIBRARY,
  verifications: LIBRARY,
  two_factors: LIBRARY,
  jobs: TECHNICAL,
  rate_limit_counters: TECHNICAL,
  idempotency_keys: TECHNICAL,
  service_heartbeats: TECHNICAL,
  permission_defaults_applied: TECHNICAL,
  staff_sessions: TECHNICAL,
  action_approvals: TECHNICAL,
  notifications_log: TECHNICAL,
  audit_log: TECHNICAL,
  number_sequences: "Tabla técnica de numeración (etapa 4, RS3): solo su contador y updated_at.",
};

export interface AuditProblem {
  table: string;
  missing: string[];
}

/** Devuelve las tablas que no tienen las cuatro columnas de auditoría y no son excepción. */
export function findTablesMissingAuditColumns(
  tables: MySqlTable[],
  exceptions: Readonly<Record<string, string>> = AUDIT_EXCEPTIONS,
): AuditProblem[] {
  const problems: AuditProblem[] = [];
  for (const table of tables) {
    const config = getTableConfig(table);
    if (config.name in exceptions) continue;
    const names = new Set(config.columns.map((column) => column.name));
    const missing = AUDIT_COLUMN_NAMES.filter((name) => !names.has(name));
    if (missing.length > 0) problems.push({ table: config.name, missing });
  }
  return problems;
}

/** Todas las tablas definidas en el módulo de esquema. */
export function tablesOf(schemaModule: Record<string, unknown>): MySqlTable[] {
  return Object.values(schemaModule).filter(isMySqlTable);
}

function isMySqlTable(value: unknown): value is MySqlTable {
  if (typeof value !== "object" || value === null) return false;
  try {
    return getTableConfig(value as MySqlTable).name !== undefined;
  } catch {
    return false;
  }
}
