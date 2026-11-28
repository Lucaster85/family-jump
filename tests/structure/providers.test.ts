import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const providersDir = path.join(process.cwd(), "src/core/providers");

// Convención (src/core/providers/README.md): cada proveedor externo es una carpeta con su
// interfaz (index.ts), su implementación real (real.ts) y su doble de prueba (fake.ts).
describe("proveedores externos", () => {
  const providers = readdirSync(providersDir).filter((entry) =>
    statSync(path.join(providersDir, entry)).isDirectory(),
  );

  it("cada proveedor trae interfaz, implementación real y doble de prueba", () => {
    for (const name of providers) {
      for (const file of ["index.ts", "real.ts", "fake.ts"]) {
        expect(
          existsSync(path.join(providersDir, name, file)),
          `al proveedor "${name}" le falta ${file}`,
        ).toBe(true);
      }
    }
  });
});
