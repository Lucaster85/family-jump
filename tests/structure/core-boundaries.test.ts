import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const coreDir = path.join(root, "src/core");

function walk(dir: string, files: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, files);
    else if (/\.(ts|tsx)$/.test(full)) files.push(full);
  }
  return files;
}

describe("estructura: src/core es lógica pura", () => {
  it("ningún archivo de src/core importa, con una ruta relativa, algo de afuera de src/core", () => {
    const offenders: string[] = [];
    for (const file of walk(coreDir)) {
      const source = readFileSync(file, "utf8");
      for (const match of source.matchAll(/(?:from|import)\s*\(?\s*["'](\.{1,2}\/[^"']*)["']/g)) {
        const target = path.resolve(path.dirname(file), match[1]);
        if (!target.startsWith(coreDir + path.sep) && target !== coreDir) {
          offenders.push(`${path.relative(root, file)} → ${match[1]}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("ningún archivo de src/core importa Next, React ni la interfaz", () => {
    const offenders: string[] = [];
    for (const file of walk(coreDir)) {
      const source = readFileSync(file, "utf8");
      for (const match of source.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)) {
        const spec = match[1];
        if (/^(next($|\/|-)|react($|\/)|react-dom($|\/)|@\/(ui|modules|app)($|\/))/.test(spec)) {
          offenders.push(`${path.relative(root, file)} → ${spec}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
