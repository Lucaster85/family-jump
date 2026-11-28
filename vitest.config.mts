import path from "node:path";
import { defineConfig } from "vitest/config";

// Las pruebas unitarias viven junto al código (`*.test.ts`) y no tocan la base.
// El proyecto `integration` (contra una MySQL real) se suma en P2.
export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    projects: [
      {
        extends: true,
        test: { name: "unit", include: ["src/**/*.test.ts"], environment: "node" },
      },
    ],
  },
});
