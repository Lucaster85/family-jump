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
