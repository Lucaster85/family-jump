import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { RESERVED_SLUGS } from "../../src/core/web/pages";

const app = path.join(process.cwd(), "src/app");

/** Carpetas de primer nivel que son direcciones de verdad (los grupos `(x)` no suman un segmento). */
function topLevelSegments(dir: string): string[] {
  const result: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (!statSync(path.join(dir, entry)).isDirectory()) continue;
    if (entry.startsWith("(")) result.push(...topLevelSegments(path.join(dir, entry)));
    else result.push(entry);
  }
  return result;
}

describe("estructura: el gestor de contenidos no puede pisar una ruta del sistema", () => {
  it("cada dirección de primer nivel de la app está en la lista de direcciones reservadas", () => {
    const segments = topLevelSegments(app).filter((segment) => !segment.startsWith("["));
    const missing = segments.filter((segment) => !RESERVED_SLUGS.includes(segment));
    expect(
      missing,
      `Sumá estas direcciones a RESERVED_SLUGS (src/core/web/pages.ts): ${missing.join(", ")}`,
    ).toEqual([]);
  });
});
