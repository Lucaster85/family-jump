import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

// Falla si el esquema del código y las migraciones no coinciden (alguien cambió el esquema
// sin generar la migración) o si las migraciones no son consistentes entre sí.
// Trabaja sobre una copia temporal: no modifica ./drizzle.
const root = process.cwd();
// La copia vive dentro del proyecto para que drizzle-kit se resuelva desde su node_modules.
const cacheDir = path.join(root, "node_modules", ".cache");
mkdirSync(cacheDir, { recursive: true });
const tmp = mkdtempSync(path.join(cacheDir, "fj-db-check-"));
const out = path.join(tmp, "drizzle");
cpSync(path.join(root, "drizzle"), out, { recursive: true });

const configPath = path.join(tmp, "drizzle.config.ts");
writeFileSync(
  configPath,
  `import { defineConfig } from "drizzle-kit";
export default defineConfig({
  dialect: "mysql",
  schema: ${JSON.stringify(path.join(root, "src/core/db/schema/index.ts"))},
  out: ${JSON.stringify(path.relative(root, out))},
});
`,
);

function kit(command: string, extra: string[] = []) {
  return spawnSync("npx", ["drizzle-kit", command, "--config", configPath, ...extra], {
    cwd: root,
    encoding: "utf8",
  });
}

function listing(dir: string) {
  return readdirSync(dir, { recursive: true }).map(String).sort();
}

let exitCode = 0;
try {
  const consistency = kit("check");
  if (consistency.status !== 0) {
    console.error(
      "Las migraciones no son consistentes entre sí:\n" + consistency.stdout + consistency.stderr,
    );
    exitCode = 1;
  } else {
    const before = listing(out);
    const generated = kit("generate", ["--name=db_check"]);
    if (generated.status !== 0) {
      console.error(
        "No se pudo comparar el esquema con las migraciones:\n" +
          generated.stdout +
          generated.stderr,
      );
      exitCode = 1;
    } else if (listing(out).join("|") !== before.join("|")) {
      console.error(
        "El esquema del código no coincide con las migraciones. Corré `npm run db:generate`, " +
          "revisá la migración y versionala.",
      );
      exitCode = 1;
    } else {
      console.log("El esquema y las migraciones coinciden.");
    }
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
process.exit(exitCode);
