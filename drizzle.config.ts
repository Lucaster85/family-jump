import { defineConfig } from "drizzle-kit";

// drizzle-kit solo se usa para GENERAR migraciones y verificarlas. No hay comando de `push`.
// La migración se aplica con `npm run db:migrate` (scripts/migrate.ts).
export default defineConfig({
  dialect: "mysql",
  schema: "./src/core/db/schema/index.ts",
  out: "./drizzle",
});
