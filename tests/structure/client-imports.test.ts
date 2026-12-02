import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Un componente de cliente ("use client") que importa algo del núcleo arrastra al navegador todo lo
 * que ese archivo importa. Si en la cadena aparece la base de datos o un módulo de Node, la app no
 * compila (pasó en la etapa 2 con las opciones de facturación). Esta prueba lo detecta antes.
 */
const root = process.cwd();
const src = path.join(root, "src");
const FORBIDDEN = /^(drizzle-orm|mysql2|sharp|better-auth|node:|@aws-sdk)/;

function walk(dir: string, files: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, files);
    else if (/\.(ts|tsx)$/.test(full) && !/\.test\.tsx?$/.test(full)) files.push(full);
  }
  return files;
}

function resolve(from: string, spec: string): string | null {
  const base = spec.startsWith("@/")
    ? path.join(src, spec.slice(2))
    : path.resolve(path.dirname(from), spec);
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")])
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  return null;
}

/** Importaciones con valor (no `import type`) de un archivo. */
function valueImports(source: string): string[] {
  const specs: string[] = [];
  for (const match of source.matchAll(
    /^(import|export)\s+(?!type\s)[^;]*?from\s+["']([^"']+)["']/gm,
  ))
    specs.push(match[2]);
  return specs;
}

/** Recorre lo que importa un archivo del núcleo y devuelve la primera cadena que llega a algo prohibido. */
function findServerChain(file: string, seen = new Set<string>()): string[] | null {
  if (seen.has(file)) return null;
  seen.add(file);
  for (const spec of valueImports(readFileSync(file, "utf8"))) {
    if (FORBIDDEN.test(spec)) return [path.relative(root, file), spec];
    if (!spec.startsWith(".") && !spec.startsWith("@/core/")) continue;
    const target = resolve(file, spec);
    if (!target || !target.startsWith(path.join(src, "core"))) continue;
    const chain = findServerChain(target, seen);
    if (chain) return [path.relative(root, file), ...chain];
  }
  return null;
}

describe("estructura: los componentes de cliente no arrastran código del servidor", () => {
  it("ningún archivo 'use client' importa, ni de forma indirecta, la base de datos o módulos de Node", () => {
    const problems: string[] = [];
    for (const file of walk(src)) {
      const source = readFileSync(file, "utf8");
      if (!/^\s*["']use client["']/.test(source)) continue;
      for (const spec of valueImports(source)) {
        if (!spec.startsWith("@/core/")) continue;
        const target = resolve(file, spec);
        if (!target) continue;
        const chain = findServerChain(target);
        if (chain) problems.push(`${path.relative(root, file)} → ${chain.join(" → ")}`);
      }
    }
    expect(problems).toEqual([]);
  });
});
