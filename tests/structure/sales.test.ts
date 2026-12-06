import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { APPEND_ONLY_TABLES } from "../../src/core/instance/setup";

/**
 * El dinero se registra como en un sistema contable (plan de la etapa 4, punto 9 de 2.3 y sección 4.4):
 * ventas, líneas, descuentos y cobros **solo se agregan**. Ningún código hace `update` ni `delete` sobre
 * esas tablas, y están en `APPEND_ONLY_TABLES` (el usuario de base de la app no puede modificarlas; la
 * prueba de integración del alta de instancia lo verifica contra la base).
 */
const MONEY_TABLES = {
  sales: "sales",
  saleItems: "sale_items",
  saleDiscounts: "sale_discounts",
  payments: "payments",
} as const;

function walk(dir: string, files: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, files);
    else if (/\.(ts|tsx)$/.test(full) && !/\.test\.tsx?$/.test(full)) files.push(full);
  }
  return files;
}

describe("estructura: el libro de ventas solo se agrega", () => {
  const files = [
    ...walk(path.join(process.cwd(), "src")),
    ...walk(path.join(process.cwd(), "scripts")),
  ];

  it("ningún código hace update ni delete sobre ventas, líneas, descuentos ni cobros", () => {
    const offenders: string[] = [];
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      for (const [variable, table] of Object.entries(MONEY_TABLES)) {
        const drizzle = new RegExp(`\\.(update|delete)\\(\\s*${variable}\\s*\\)`);
        const raw = new RegExp(`(UPDATE|DELETE\\s+FROM)\\s+\`?${table}\`?\\b`, "i");
        if (drizzle.test(source) || raw.test(source))
          offenders.push(`${path.relative(process.cwd(), file)} → ${table}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("ventas, líneas, descuentos y cobros están en APPEND_ONLY_TABLES", () => {
    for (const table of ["sales", "sale_items", "sale_discounts", "payments"])
      expect(APPEND_ONLY_TABLES as readonly string[]).toContain(table);
  });
});
