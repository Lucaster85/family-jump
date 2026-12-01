import { describe, expect, it } from "vitest";
import {
  BLOCK_TYPES,
  MAX_BLOCKS_PER_PAGE,
  blocksMediaIds,
  createBlock,
  duplicateBlock,
  migrateBlock,
  parseBlocks,
  renderableBlocks,
  type Block,
} from "./blocks";
import { newId } from "../ids";

const mediaId = newId();

const hero = (data: Record<string, unknown> = {}): Block => ({
  ...createBlock("hero"),
  data: {
    mediaId: null,
    title: "Bienvenidos",
    subtitle: "",
    buttonText: "",
    buttonTarget: "",
    ...data,
  },
});
const text = (data: Record<string, unknown> = {}): Block => ({
  ...createBlock("text"),
  data: { heading: "", body: "Hola **mundo**", ...data },
});
const image = (data: Record<string, unknown> = {}): Block => ({
  ...createBlock("image"),
  data: { mediaId, caption: "", linkTarget: "", ...data },
});

describe("createBlock y duplicateBlock", () => {
  it("un bloque nuevo trae los valores iniciales de su tipo, visible y con la versión actual", () => {
    for (const type of Object.keys(BLOCK_TYPES) as (keyof typeof BLOCK_TYPES)[]) {
      const block = createBlock(type);
      expect(block.visible).toBe(true);
      expect(block.schemaVersion).toBe(BLOCK_TYPES[type].version);
      expect(block.id).toMatch(/^[0-9A-Z]{26}$/);
    }
  });
  it("duplicar da un identificador nuevo y una copia independiente", () => {
    const original = text();
    const copy = duplicateBlock(original);
    expect(copy.id).not.toBe(original.id);
    copy.data.body = "otro";
    expect(original.data.body).toBe("Hola **mundo**");
  });
});

describe("parseBlocks: borrador", () => {
  it("deja guardar a medio hacer: campos vacíos y sin medio", () => {
    const result = parseBlocks(
      [createBlock("hero"), createBlock("text"), createBlock("image")],
      "draft",
    );
    expect(result.ok).toBe(true);
  });

  it("respeta los límites de caracteres, para no romper el diseño", () => {
    expect(parseBlocks([hero({ title: "x".repeat(81) })], "draft").ok).toBe(false);
    expect(parseBlocks([hero({ subtitle: "x".repeat(161) })], "draft").ok).toBe(false);
    expect(parseBlocks([hero({ buttonText: "x".repeat(31) })], "draft").ok).toBe(false);
    expect(parseBlocks([text({ body: "x".repeat(4001) })], "draft").ok).toBe(false);
    expect(parseBlocks([image({ caption: "x".repeat(151) })], "draft").ok).toBe(false);
    expect(parseBlocks([hero({ title: "x".repeat(80) })], "draft").ok).toBe(true);
  });

  it("rechaza links peligrosos en cualquier campo de link o de texto", () => {
    for (const bad of [
      "javascript:alert(1)",
      "//otro.sitio",
      "http://sin-https.com",
      "data:text/html,x",
    ]) {
      expect(parseBlocks([hero({ buttonTarget: bad })], "draft").ok, bad).toBe(false);
      expect(parseBlocks([image({ linkTarget: bad })], "draft").ok, bad).toBe(false);
    }
    expect(parseBlocks([text({ body: "[clic](javascript:alert(1))" })], "draft").ok).toBe(false);
    expect(parseBlocks([hero({ buttonText: "Ir", buttonTarget: "/cumples" })], "draft").ok).toBe(
      true,
    );
    expect(parseBlocks([image({ linkTarget: "https://ejemplo.com" })], "draft").ok).toBe(true);
  });

  it("rechaza lo mal formado: tipo desconocido, identificador inválido, repetidos y demasiados bloques", () => {
    const a = text();
    expect(parseBlocks("no es una lista", "draft").ok).toBe(false);
    expect(parseBlocks([{ ...a, type: "inventado" }], "draft").ok).toBe(false);
    expect(parseBlocks([{ ...a, id: "corto" }], "draft").ok).toBe(false);
    expect(parseBlocks([a, a], "draft").ok).toBe(false);
    expect(parseBlocks([{ ...a, schemaVersion: 99 }], "draft").ok).toBe(false);
    expect(parseBlocks([{ ...a, data: null }], "draft").ok).toBe(false);
    const many = Array.from({ length: MAX_BLOCKS_PER_PAGE + 1 }, () => text());
    expect(parseBlocks(many, "draft").ok).toBe(false);
  });

  it("el mensaje dice en qué bloque está el problema", () => {
    const result = parseBlocks([text(), hero({ title: "x".repeat(81) })], "draft");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.problems[0].position).toBe(2);
      expect(result.problems[0].message).toContain("Portada");
    }
  });
});

describe("parseBlocks: publicar", () => {
  it("pide lo obligatorio de cada tipo", () => {
    expect(parseBlocks([hero({ title: "" })], "publish").ok).toBe(false);
    expect(parseBlocks([text({ body: "" })], "publish").ok).toBe(false);
    expect(parseBlocks([image({ mediaId: null })], "publish").ok).toBe(false);
    expect(parseBlocks([hero(), text(), image()], "publish").ok).toBe(true);
  });

  it("el botón de la portada necesita texto y link juntos", () => {
    expect(parseBlocks([hero({ buttonText: "Ir" })], "publish").ok).toBe(false);
    expect(parseBlocks([hero({ buttonTarget: "/cumples" })], "publish").ok).toBe(false);
    expect(parseBlocks([hero({ buttonText: "Ir", buttonTarget: "/cumples" })], "publish").ok).toBe(
      true,
    );
  });
});

describe("migrateBlock y renderableBlocks", () => {
  it("un bloque de la versión actual no cambia, y un tipo desconocido se descarta", () => {
    const block = text();
    expect(migrateBlock(block)).toEqual({ schemaVersion: 1, data: block.data });
    expect(migrateBlock({ type: "inventado", schemaVersion: 1, data: {} })).toBeNull();
  });

  it("una versión vieja se lleva a la actual aplicando cada paso", () => {
    const original = BLOCK_TYPES.text.version;
    // Se simula un cambio futuro del tipo: la versión 1 pasa a la 2 renombrando un campo.
    const definition = BLOCK_TYPES.text as {
      version: number;
      migrations: Record<number, (d: Record<string, unknown>) => Record<string, unknown>>;
    };
    definition.version = 2;
    definition.migrations[1] = (data) => ({ heading: data.title ?? "", body: data.body ?? "" });
    try {
      expect(
        migrateBlock({ type: "text", schemaVersion: 1, data: { title: "Viejo", body: "x" } }),
      ).toEqual({
        schemaVersion: 2,
        data: { heading: "Viejo", body: "x" },
      });
      // Sin el paso intermedio no se puede abrir.
      delete definition.migrations[1];
      expect(migrateBlock({ type: "text", schemaVersion: 1, data: {} })).toBeNull();
    } finally {
      definition.version = original;
      delete definition.migrations[1];
    }
  });

  it("renderableBlocks omite los ocultos, los de tipo desconocido y los que no se pueden abrir, sin romper", () => {
    const visible = text();
    const hidden = { ...text(), visible: false };
    const unknown = { ...text(), type: "inventado" };
    const broken = { ...hero(), data: { title: 123 } as unknown as Record<string, unknown> };
    const result = renderableBlocks([visible, hidden, unknown, broken, image()]);
    expect(result.map((b) => b.type)).toEqual(["text", "image"]);
  });
});

describe("blocksMediaIds", () => {
  it("junta los medios de todos los bloques, sin repetir", () => {
    const other = newId();
    expect(blocksMediaIds([hero({ mediaId: other }), image(), image(), text()]).sort()).toEqual(
      [mediaId, other].sort(),
    );
    expect(blocksMediaIds([text()])).toEqual([]);
  });
});
