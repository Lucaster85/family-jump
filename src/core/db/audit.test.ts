import { mysqlTable, varchar } from "drizzle-orm/mysql-core";
import { describe, expect, it } from "vitest";
import { findTablesMissingAuditColumns, tablesOf } from "./audit";
import { auditColumns, primaryKeyColumn } from "./columns";

const complete = mysqlTable("complete_table", {
  id: primaryKeyColumn(),
  name: varchar("name", { length: 20 }),
  ...auditColumns(),
});
const incomplete = mysqlTable("incomplete_table", { id: primaryKeyColumn() });
const excepted = mysqlTable("jobs", { id: primaryKeyColumn() });

describe("auditoría de tablas", () => {
  it("acepta una tabla con las cuatro columnas", () => {
    expect(findTablesMissingAuditColumns([complete])).toEqual([]);
  });

  it("marca la tabla a la que le faltan columnas y dice cuáles", () => {
    expect(findTablesMissingAuditColumns([incomplete])).toEqual([
      {
        table: "incomplete_table",
        missing: ["created_at", "updated_at", "created_by", "updated_by"],
      },
    ]);
  });

  it("deja pasar las excepciones declaradas", () => {
    expect(findTablesMissingAuditColumns([excepted])).toEqual([]);
  });

  it("encuentra las tablas dentro de un módulo de esquema", () => {
    expect(tablesOf({ complete, other: 42, text: "x" })).toEqual([complete]);
  });
});
