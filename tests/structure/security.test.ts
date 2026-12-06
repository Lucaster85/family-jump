import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ALLOWED_API_ROUTES } from "../../src/core/api-routes";
import "../../src/core/lookups/definitions";
import { ALLOWED_LOOKUP_FIELDS, allLookups } from "../../src/core/lookups";

const root = process.cwd();

function walk(dir: string, files: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, files);
    else files.push(full);
  }
  return files;
}

/** Devuelve los problemas de un archivo "use server": toda exportación tiene que ser `defineAction(...)`. */
export function findNonDefineActionExports(source: string): string[] {
  if (!/^\s*["']use server["']/.test(source)) return [];
  const problems: string[] = [];
  for (const match of source.matchAll(
    /^export\s+(?:default\s+)?(async\s+function|function|const|let|var|class)\s+(\w+)?([^\n]*)/gm,
  )) {
    const [, kind, name, rest] = match;
    if (kind === "const") {
      const after = source.slice(match.index! + match[0].length - rest.length);
      const isDefineAction = /^\s*=\s*defineAction\s*[(<]/.test(
        after.split("\n").slice(0, 3).join("\n"),
      );
      if (!isDefineAction) problems.push(`${name}: se exporta sin defineAction`);
    } else {
      problems.push(`${name ?? "(anónima)"}: una acción escrita a mano (${kind})`);
    }
  }
  return problems;
}

describe("estructura: acciones del servidor", () => {
  it("toda acción del servidor está hecha con defineAction", () => {
    const sourceFiles = walk(path.join(root, "src")).filter(
      (file) =>
        /\.(ts|tsx)$/.test(file) && !file.endsWith(".test.ts") && !file.endsWith(".test.tsx"),
    );
    const offenders: string[] = [];
    for (const file of sourceFiles) {
      for (const problem of findNonDefineActionExports(readFileSync(file, "utf8"))) {
        offenders.push(`${path.relative(root, file)} → ${problem}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("el verificador detecta una acción escrita a mano y acepta defineAction", () => {
    const bad = `"use server";\nexport async function borrarTodo() {}\nexport const otra = async () => {};`;
    expect(findNonDefineActionExports(bad)).toHaveLength(2);
    const good = `"use server";\nimport { defineAction } from "x";\nexport const crear = defineAction({\n name: "a" });\nexport const editar = defineAction<Foo>({ name: "b" });`;
    expect(findNonDefineActionExports(good)).toEqual([]);
    expect(findNonDefineActionExports(`export async function normal() {}`)).toEqual([]);
  });
});

describe("estructura: rutas de api", () => {
  it("toda ruta de api/ está en la lista permitida, y la lista no tiene rutas que no existen", () => {
    const apiDir = path.join(root, "src/app/api");
    const found = walk(apiDir)
      .filter((file) => /route\.(ts|tsx)$/.test(file))
      .map((file) => "/api/" + path.relative(apiDir, path.dirname(file)).split(path.sep).join("/"))
      .map((route) => route.replace(/\/$/, ""));
    const allowed = ALLOWED_API_ROUTES.map((route) => route.route);
    expect(found.sort()).toEqual([...allowed].sort());
  });

  it("cada ruta permitida tiene su protección anotada", () => {
    for (const route of ALLOWED_API_ROUTES) {
      expect(route.protection.length, route.route).toBeGreaterThan(20);
    }
  });
});

describe("estructura: lookups", () => {
  it("ningún lookup devuelve un campo fuera de la lista permitida", () => {
    for (const lookup of allLookups()) {
      for (const field of lookup.fields) {
        expect(ALLOWED_LOOKUP_FIELDS as readonly string[], `${lookup.key}.${field}`).toContain(
          field,
        );
      }
    }
    expect([...ALLOWED_LOOKUP_FIELDS]).toEqual(["id", "name", "code", "order", "level", "active"]);
  });
});

describe("estructura: pantallas de administración de la web", () => {
  it("toda pantalla de Web exige el permiso con el mismo helper que las acciones", () => {
    const pages = walk(path.join(root, "src/app/admin/web")).filter((file) =>
      /page\.tsx$/.test(file),
    );
    expect(pages.length).toBeGreaterThan(0);
    const unguarded = pages
      .filter(
        (file) =>
          !/await requirePermission\(\s*["'][a-z]+\.[a-z]+["']\s*\)/.test(
            readFileSync(file, "utf8"),
          ),
      )
      .map((file) => path.relative(root, file));
    expect(unguarded, "Estas pantallas no llaman a requirePermission").toEqual([]);
  });

  it("toda pantalla de Clientes y de Legales (etapa 2) exige su permiso", () => {
    const pages = ["src/app/admin/clientes", "src/app/admin/legales"].flatMap((dir) =>
      walk(path.join(root, dir)).filter((file) => /page\.tsx$/.test(file)),
    );
    expect(pages.length).toBeGreaterThan(4);
    const unguarded = pages
      .filter(
        (file) =>
          !/await requirePermission\(\s*["'][a-z]+\.[a-z_]+["']\s*\)/.test(
            readFileSync(file, "utf8"),
          ),
      )
      .map((file) => path.relative(root, file));
    expect(unguarded, "Estas pantallas no llaman a requirePermission").toEqual([]);
  });

  it("toda pantalla del Catálogo exige catalog.manage, promotions.manage o (etapa 4) catalog.web_pause", () => {
    const pages = walk(path.join(root, "src/app/admin/catalogo")).filter((file) =>
      /page\.tsx$/.test(file),
    );
    expect(pages.length).toBeGreaterThan(6);
    const unguarded = pages
      .filter(
        (file) =>
          !/await requirePermission\(\s*["']((catalog|promotions)\.manage|catalog\.web_pause)["']\s*\)/.test(
            readFileSync(file, "utf8"),
          ),
      )
      .map((file) => path.relative(root, file));
    expect(unguarded, "Estas pantallas no llaman a requirePermission").toEqual([]);
  });

  it("toda pantalla de Reservas (etapa 4) exige un permiso de reservas", () => {
    const pages = walk(path.join(root, "src/app/admin/reservas")).filter((file) =>
      /page\.tsx$/.test(file),
    );
    expect(pages.length).toBeGreaterThan(4);
    const unguarded = pages
      .filter(
        (file) =>
          !/await requirePermission\(\s*["']bookings\.[a-z]+["']\s*\)/.test(
            readFileSync(file, "utf8"),
          ),
      )
      .map((file) => path.relative(root, file));
    expect(unguarded, "Estas pantallas no llaman a requirePermission").toEqual([]);
  });

  it("toda pantalla de la cuenta del cliente exige su sesión y no se indexa", () => {
    const pages = walk(path.join(root, "src/app/(public)/cuenta")).filter((file) =>
      /page\.tsx$/.test(file),
    );
    expect(pages.length).toBeGreaterThan(6);
    for (const file of pages) {
      const source = readFileSync(file, "utf8");
      expect(
        /requirePortalCustomer\(|getCustomerSession\(/.test(source),
        `${path.relative(root, file)} no exige la sesión del cliente`,
      ).toBe(true);
      expect(source, `${path.relative(root, file)} se podría indexar`).toMatch(
        /robots:\s*\{\s*index:\s*false/,
      );
    }
  });

  it("la vista previa de borradores también exige el permiso", () => {
    const source = readFileSync(
      path.join(root, "src/app/(public)/vista-previa/[id]/page.tsx"),
      "utf8",
    );
    expect(source).toMatch(/await requirePermission\(\s*["']web\.manage["']\s*\)/);
    expect(source).toMatch(/robots:\s*\{\s*index:\s*false/);
  });

  it("ningún bloque dibuja HTML crudo: el único dangerouslySetInnerHTML permitido es el de datos propios (JSON-LD, SVG de QR, estilo de marca)", () => {
    const allowed = new Set([
      "src/ui/qr-code.tsx",
      "src/app/brand-style.tsx",
      "src/app/(public)/page.tsx",
      "src/app/(public)/preguntas-frecuentes/page.tsx",
    ]);
    const offenders = walk(path.join(root, "src"))
      .filter((file) => /\.tsx$/.test(file) && !/\.test\.tsx$/.test(file))
      .filter((file) => readFileSync(file, "utf8").includes("dangerouslySetInnerHTML"))
      .map((file) => path.relative(root, file))
      .filter((file) => !allowed.has(file));
    expect(offenders).toEqual([]);
  });
});
