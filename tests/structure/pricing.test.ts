import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// El precio que se cobra se calcula en un solo lugar (plan de la etapa 3, paso CA6): nada fuera de
// src/core/pricing y src/modules/catalog/pricing.ts usa el motor (`applyPromotions`, `resolveUnitPrice`).
// Así ninguna pantalla ni acción calcula un precio por su cuenta: todas pasan por `quoteCart`.
const root = process.cwd();
const ALLOWED = [
  path.join("src", "core", "pricing"),
  path.join("src", "modules", "catalog", "pricing.ts"),
];
const ENGINE = /\b(applyPromotions|resolveUnitPrice)\b/;

function walk(dir: string, files: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, files);
    else if (/\.(ts|tsx)$/.test(entry)) files.push(full);
  }
  return files;
}

export function findEngineUses(files: { file: string; source: string }[]): string[] {
  return files
    .filter(({ file }) => !ALLOWED.some((allowed) => file.startsWith(allowed)))
    .filter(({ source }) => ENGINE.test(source))
    .map(({ file }) => file);
}

describe("estructura: un solo punto de entrada para los precios", () => {
  it("nada fuera del motor y de quoteCart usa applyPromotions ni resolveUnitPrice", () => {
    const files = walk(path.join(root, "src")).map((full) => ({
      file: path.relative(root, full),
      source: readFileSync(full, "utf8"),
    }));
    expect(findEngineUses(files)).toEqual([]);
  });

  it("el verificador detecta un uso fuera de lugar", () => {
    expect(
      findEngineUses([
        {
          file: "src/modules/web/precio.ts",
          source: "import { resolveUnitPrice } from '@/core/pricing/price';",
        },
        { file: "src/modules/catalog/pricing.ts", source: "applyPromotions()" },
        { file: "src/core/pricing/quote.ts", source: "applyPromotions()" },
      ]),
    ).toEqual(["src/modules/web/precio.ts"]);
  });
});
