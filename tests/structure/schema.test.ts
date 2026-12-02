import { getTableConfig } from "drizzle-orm/mysql-core";
import { describe, expect, it } from "vitest";
import { AUDIT_EXCEPTIONS, findTablesMissingAuditColumns, tablesOf } from "../../src/core/db/audit";
import * as schema from "../../src/core/db/schema";

describe("estructura del esquema", () => {
  it("toda tabla lleva las cuatro columnas de auditoría, salvo las excepciones declaradas", () => {
    expect(findTablesMissingAuditColumns(tablesOf(schema))).toEqual([]);
  });

  it("cada excepción de auditoría explica su motivo", () => {
    for (const [table, reason] of Object.entries(AUDIT_EXCEPTIONS)) {
      expect(reason.length, `la excepción "${table}" no tiene motivo`).toBeGreaterThan(10);
    }
  });
});

describe("nombres del esquema", () => {
  // MySQL no acepta nombres de más de 64 caracteres. Pasó en la etapa 2 con una clave foránea
  // automática de las firmas: la migración fallaba al aplicarse.
  it("ninguna clave foránea, índice o restricción supera los 64 caracteres", () => {
    const tooLong: string[] = [];
    for (const table of tablesOf(schema)) {
      const config = getTableConfig(table);
      const names = [
        ...config.foreignKeys.map((fk) => fk.getName()),
        ...config.indexes.map((index) => index.config.name),
        ...config.checks.map((check) => check.name),
        ...config.uniqueConstraints.map((unique) => unique.getName()),
      ];
      for (const name of names)
        if (name && name.length > 64) tooLong.push(`${config.name}: ${name}`);
    }
    expect(tooLong).toEqual([]);
  });
});
