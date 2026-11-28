import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { HELP_TOPICS } from "../../src/content/help";

const root = process.cwd();
const helpDir = path.join(root, "src/content/help");

function walk(dir: string, files: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, files);
    else files.push(full);
  }
  return files;
}

/** ¿Existe la pantalla de esa dirección (patrón con `[segmentos]`) como página de `src/app`? */
function screenExists(screen: string): boolean {
  const segments = screen.split("/").filter(Boolean);
  return ["page.tsx", "page.ts"].some((name) =>
    existsSync(path.join(root, "src/app", ...segments.map((s) => s.replace(/^_/, "%5F")), name)),
  );
}

describe("estructura: el índice de la ayuda es válido", () => {
  it("cada entrada tiene su archivo y cada archivo está en el índice", () => {
    for (const topic of HELP_TOPICS) {
      expect(existsSync(path.join(helpDir, topic.file)), `${topic.id}: falta ${topic.file}`).toBe(
        true,
      );
    }
    const files = readdirSync(helpDir).filter((f) => f.endsWith(".md"));
    expect(files.sort()).toEqual(HELP_TOPICS.map((t) => t.file).sort());
  });

  it("los identificadores no se repiten y cada entrada trae título, categoría y palabras clave", () => {
    const ids = HELP_TOPICS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const topic of HELP_TOPICS) {
      expect(topic.title.length, topic.id).toBeGreaterThan(3);
      expect(topic.category.length, topic.id).toBeGreaterThan(2);
      expect(topic.keywords.length, topic.id).toBeGreaterThan(0);
      expect(topic.id).toMatch(/^[a-z0-9-]+$/);
    }
  });

  it("cada archivo termina con su <!-- ref: … --> y los archivos de código a los que apunta existen", () => {
    for (const topic of HELP_TOPICS) {
      const source = readFileSync(path.join(helpDir, topic.file), "utf8");
      const match = /<!--\s*ref:\s*([^]*?)-->\s*$/.exec(source);
      expect(match, `${topic.file} no termina con <!-- ref: … -->`).not.toBeNull();
      for (const file of match![1]
        .split(",")
        .map((f) => f.trim())
        .filter(Boolean)) {
        expect(
          existsSync(path.join(root, file)),
          `${topic.file} apunta a ${file}, que no existe`,
        ).toBe(true);
      }
    }
  });

  it("las direcciones de pantalla que declara cada tema existen", () => {
    for (const topic of HELP_TOPICS) {
      for (const screen of topic.screens) {
        expect(screenExists(screen), `${topic.id}: la pantalla ${screen} no existe`).toBe(true);
      }
    }
  });

  it("no hay dos temas para la misma pantalla", () => {
    const seen = new Map<string, string>();
    for (const topic of HELP_TOPICS) {
      for (const screen of topic.screens) {
        expect(seen.has(screen), `${screen} la documentan ${seen.get(screen)} y ${topic.id}`).toBe(
          false,
        );
        seen.set(screen, topic.id);
      }
    }
  });

  it("todo botón de ayuda de una pantalla (helpTopic) apunta a un tema que existe", () => {
    const ids = new Set(HELP_TOPICS.map((t) => t.id));
    const offenders: string[] = [];
    for (const file of walk(path.join(root, "src")).filter((f) => /\.tsx$/.test(f))) {
      for (const match of readFileSync(file, "utf8").matchAll(/helpTopic="([^"]+)"/g)) {
        if (!ids.has(match[1])) offenders.push(`${path.relative(root, file)} → ${match[1]}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("la ayuda no lleva nombres de un cliente en los textos (es igual para todas las instalaciones)", () => {
    for (const topic of HELP_TOPICS) {
      const text = readFileSync(path.join(helpDir, topic.file), "utf8");
      expect(text, topic.file).not.toMatch(/altitude|salto alto|neftis/i);
    }
  });
});
