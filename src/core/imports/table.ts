import ExcelJS from "exceljs";
import { zipUncompressedSize } from "./zip";
import Papa from "papaparse";

export interface ParsedTable {
  headers: string[];
  /** Cada fila con sus valores como texto, por nombre de columna del archivo. */
  rows: Record<string, string>[];
}

export class ImportFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImportFileError";
  }
}

/** Máximo de filas por archivo. */
export const MAX_IMPORT_ROWS = 20_000;
/** Máximo de tamaño del archivo: 10 MB. */
export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
/** Máximo de tamaño de una planilla ya descomprimida (protege de las "bombas de compresión"). */
export const MAX_XLSX_UNCOMPRESSED_BYTES = 100 * 1024 * 1024;

/** Quita acentos, mayúsculas y espacios de los extremos: así "Fecha " y "fecha" son la misma columna. */
export function normalizeHeader(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
}

/** Tipo de archivo por CONTENIDO: una planilla de Excel es un zip; todo lo demás se lee como CSV. */
export function detectFormat(buffer: Buffer): "xlsx" | "csv" {
  return buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04
    ? "xlsx"
    : "csv";
}

function cellToText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "object") {
    if ("text" in value && typeof value.text === "string") return value.text.trim();
    if ("result" in value && value.result !== undefined && value.result !== null)
      return cellToText(value.result as ExcelJS.CellValue);
    if ("richText" in value)
      return value.richText
        .map((part) => part.text)
        .join("")
        .trim();
    return "";
  }
  return String(value).trim();
}

/** Lee un CSV o una planilla (primera hoja, encabezados en la fila 1). */
export async function parseTable(buffer: Buffer): Promise<ParsedTable> {
  if (buffer.length === 0) throw new ImportFileError("El archivo está vacío.");
  if (buffer.length > MAX_IMPORT_BYTES) throw new ImportFileError("El archivo pesa más de 10 MB.");

  let table: ParsedTable;
  if (detectFormat(buffer) === "xlsx") {
    const uncompressed = zipUncompressedSize(buffer);
    if (uncompressed === null || uncompressed > MAX_XLSX_UNCOMPRESSED_BYTES) {
      throw new ImportFileError(
        "La planilla es demasiado grande o no se puede leer. Probá guardarla de nuevo desde Excel.",
      );
    }
    const workbook = new ExcelJS.Workbook();
    try {
      await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    } catch {
      throw new ImportFileError("No pudimos leer la planilla. ¿Es un archivo de Excel válido?");
    }
    const sheet = workbook.worksheets[0];
    if (!sheet) throw new ImportFileError("La planilla no tiene hojas.");
    const headers: string[] = [];
    sheet.getRow(1).eachCell({ includeEmpty: true }, (cell, column) => {
      headers[column - 1] = cellToText(cell.value);
    });
    const rows: Record<string, string>[] = [];
    sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber === 1) return;
      const record: Record<string, string> = {};
      let hasData = false;
      headers.forEach((header, index) => {
        const text = cellToText(row.getCell(index + 1).value);
        if (header) record[header] = text;
        if (text) hasData = true;
      });
      if (hasData) rows.push(record);
    });
    table = { headers: headers.filter(Boolean), rows };
  } else {
    if (buffer.includes(0))
      throw new ImportFileError("El archivo no parece ser un CSV ni una planilla.");
    const text = buffer.toString("utf8").replace(/^﻿/, "");
    const parsed = Papa.parse<Record<string, string>>(text, {
      header: true,
      skipEmptyLines: "greedy",
      transformHeader: (header) => header.trim(),
      transform: (value) => value.trim(),
    });
    table = { headers: (parsed.meta.fields ?? []).filter(Boolean), rows: parsed.data };
  }

  if (table.rows.length > MAX_IMPORT_ROWS) {
    throw new ImportFileError(`El archivo tiene más de ${MAX_IMPORT_ROWS} filas.`);
  }
  return table;
}
