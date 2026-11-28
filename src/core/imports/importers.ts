import type { PermissionKey } from "../auth/permissions";
import type { Transaction } from "../db/client";
import { normalizeHeader, type ParsedTable } from "./table";

export interface ImportColumn {
  /** Nombre interno de la columna. */
  key: string;
  /** Cómo se llama en la planilla (y en los mensajes). */
  label: string;
  required?: boolean;
  /** Otros nombres que se aceptan en el encabezado. */
  aliases?: string[];
}

export type RowResult<T> =
  { ok: true; value: T } | { ok: false; errors: { column: string; message: string }[] };

export interface ImportContext {
  /** Quien subió el archivo: queda como autor de lo que se guarde. */
  actorId: string | null;
  locationId: string | null;
  importJobId: string;
}

/**
 * Un importador se define con su tipo, su permiso, sus columnas, la validación de una fila y
 * cómo se guarda. El motor se ocupa del resto: subir, validar en segundo plano, revisar,
 * confirmar, importar por tandas y borrar el archivo.
 */
export interface ImporterDefinition<T = unknown> {
  type: string;
  /** Nombre en español para las pantallas. */
  label: string;
  /** Permiso que exige subir, confirmar y cancelar este tipo de importación. */
  permission: PermissionKey;
  columns: ImportColumn[];
  /** Valida una fila (las claves son las `key` de las columnas). */
  validateRow(row: Record<string, string>): RowResult<T>;
  /** Guarda una tanda de filas válidas, adentro de la transacción que arma el motor. */
  save(tx: Transaction, rows: T[], context: ImportContext): Promise<void>;
  /** Filas por transacción. */
  batchSize?: number;
}

const registry = new Map<string, ImporterDefinition>();

export function defineImporter<T>(definition: ImporterDefinition<T>): ImporterDefinition<T> {
  registry.set(definition.type, definition as ImporterDefinition);
  return definition;
}

export function getImporter(type: string): ImporterDefinition | undefined {
  return registry.get(type);
}

export function allImporters(): ImporterDefinition[] {
  return [...registry.values()];
}

/** Solo para las pruebas. */
export function clearImporters(): void {
  registry.clear();
}

export interface ValidationReport<T> {
  total: number;
  valid: T[];
  /** Una entrada por cada error: fila de la planilla (la 1 es el encabezado), columna y motivo. */
  errors: { row: number; column: string; message: string }[];
  /** Cuántas filas tienen al menos un error. */
  errorRows: number;
  missingColumns: string[];
}

/** Cuántos errores se guardan en el informe (el conteo de filas con error es completo). */
export const MAX_REPORTED_ERRORS = 200;

/** Valida una tabla completa con un importador. El informe nunca incluye la fila entera. */
export function validateTable<T>(
  importer: ImporterDefinition<T>,
  table: ParsedTable,
): ValidationReport<T> {
  // Qué encabezado del archivo corresponde a cada columna.
  const headerFor = new Map<string, string>();
  for (const column of importer.columns) {
    const accepted = [column.key, column.label, ...(column.aliases ?? [])].map(normalizeHeader);
    const found = table.headers.find((header) => accepted.includes(normalizeHeader(header)));
    if (found) headerFor.set(column.key, found);
  }
  const missingColumns = importer.columns
    .filter((c) => c.required !== false && !headerFor.has(c.key))
    .map((c) => c.label);
  if (missingColumns.length > 0) {
    return { total: table.rows.length, valid: [], errors: [], errorRows: 0, missingColumns };
  }

  const valid: T[] = [];
  const errors: ValidationReport<T>["errors"] = [];
  let errorRows = 0;
  table.rows.forEach((raw, index) => {
    const row: Record<string, string> = {};
    for (const column of importer.columns) {
      const header = headerFor.get(column.key);
      row[column.key] = header ? (raw[header] ?? "") : "";
    }
    const result = importer.validateRow(row);
    if (result.ok) {
      valid.push(result.value);
      return;
    }
    errorRows += 1;
    for (const error of result.errors) {
      if (errors.length < MAX_REPORTED_ERRORS) {
        errors.push({ row: index + 2, column: error.column, message: error.message });
      }
    }
  });
  return { total: table.rows.length, valid, errors, errorRows, missingColumns: [] };
}
