import { describe, expect, it } from "vitest";
import {
  BLOCK_TYPES,
  MAX_BLOCKS_PER_PAGE,
  blocksMediaIds,
  createBlock,
  dropMissingMedia,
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

describe("bloques de contenido: tarjetas, atracciones, galería, eventos, preguntas, contacto, reserva y consulta", () => {
  const card = (over: Record<string, unknown> = {}) => ({
    mediaId: null,
    title: "Cumples",
    text: "",
    linkTarget: "",
    ...over,
  });
  const block = (type: keyof typeof BLOCK_TYPES, data: Record<string, unknown>): Block => ({
    ...createBlock(type),
    data,
  });

  it("todos los tipos se crean y se pueden guardar vacíos como borrador", () => {
    const types = Object.keys(BLOCK_TYPES) as (keyof typeof BLOCK_TYPES)[];
    expect(types).toEqual(
      expect.arrayContaining([
        "cards",
        "attractions",
        "gallery",
        "events",
        "faq",
        "contact",
        "booking",
        "inquiry",
      ]),
    );
    expect(
      parseBlocks(
        types.map((type) => createBlock(type)),
        "draft",
      ).ok,
    ).toBe(true);
  });

  it("tarjetas: hasta 8, cada una con título, y links seguros", () => {
    expect(
      parseBlocks(
        [block("cards", { heading: "", items: Array.from({ length: 9 }, () => card()) })],
        "draft",
      ).ok,
    ).toBe(false);
    expect(
      parseBlocks(
        [block("cards", { heading: "", items: [card({ title: "x".repeat(61) })] })],
        "draft",
      ).ok,
    ).toBe(false);
    expect(
      parseBlocks(
        [block("cards", { heading: "", items: [card({ text: "x".repeat(121) })] })],
        "draft",
      ).ok,
    ).toBe(false);
    expect(
      parseBlocks(
        [block("cards", { heading: "", items: [card({ linkTarget: "javascript:alert(1)" })] })],
        "draft",
      ).ok,
    ).toBe(false);
    expect(parseBlocks([block("cards", { heading: "", items: [] })], "publish").ok).toBe(false);
    expect(
      parseBlocks([block("cards", { heading: "", items: [card({ title: "" })] })], "publish").ok,
    ).toBe(false);
    expect(
      parseBlocks(
        [block("cards", { heading: "", items: [card({ linkTarget: "/cumples" })] })],
        "publish",
      ).ok,
    ).toBe(true);
  });

  it("atracciones: hasta 24, cada una con nombre", () => {
    const item = (name: string) => ({ mediaId: null, name, description: "" });
    expect(
      parseBlocks(
        [block("attractions", { heading: "", items: Array.from({ length: 25 }, () => item("x")) })],
        "draft",
      ).ok,
    ).toBe(false);
    expect(
      parseBlocks(
        [
          block("attractions", {
            heading: "",
            items: [{ ...item("x"), description: "x".repeat(141) }],
          }),
        ],
        "draft",
      ).ok,
    ).toBe(false);
    expect(
      parseBlocks([block("attractions", { heading: "", items: [item("")] })], "publish").ok,
    ).toBe(false);
    expect(
      parseBlocks([block("attractions", { heading: "", items: [item("Trampolín")] })], "publish")
        .ok,
    ).toBe(true);
  });

  it("galería: hasta 12 fotos y al menos una para publicar", () => {
    const ids = Array.from({ length: 13 }, () => newId());
    expect(parseBlocks([block("gallery", { heading: "", mediaIds: ids })], "draft").ok).toBe(false);
    expect(parseBlocks([block("gallery", { heading: "", mediaIds: [] })], "publish").ok).toBe(
      false,
    );
    expect(
      parseBlocks([block("gallery", { heading: "", mediaIds: ids.slice(0, 12) })], "publish").ok,
    ).toBe(true);
    expect(
      parseBlocks([block("gallery", { heading: "", mediaIds: ["no-es-un-id"] })], "draft").ok,
    ).toBe(false);
  });

  it("cumpleaños y eventos: título obligatorio, botón completo, texto acotado y sin links peligrosos", () => {
    const events = (over: Record<string, unknown> = {}) =>
      block("events", {
        title: "Cumples",
        body: "",
        mediaId: null,
        buttonText: "",
        buttonTarget: "",
        ...over,
      });
    expect(parseBlocks([events({ title: "" })], "publish").ok).toBe(false);
    expect(parseBlocks([events({ buttonText: "Ir" })], "publish").ok).toBe(false);
    expect(parseBlocks([events({ body: "x".repeat(2001) })], "draft").ok).toBe(false);
    expect(parseBlocks([events({ body: "[x](javascript:alert(1))" })], "draft").ok).toBe(false);
    expect(
      parseBlocks([events({ buttonText: "Ir", buttonTarget: "/reservar" })], "publish").ok,
    ).toBe(true);
  });

  it("preguntas: la sección es del sistema (system:<clave>) o un identificador, nunca otra cosa", () => {
    const faq = (sectionRef: string) => block("faq", { heading: "", sectionRef });
    expect(parseBlocks([faq("")], "publish").ok).toBe(false);
    expect(parseBlocks([faq("system:account")], "publish").ok).toBe(true);
    expect(parseBlocks([faq(newId())], "publish").ok).toBe(true);
    expect(parseBlocks([faq("<script>")], "draft").ok).toBe(false);
    expect(parseBlocks([faq("system:" + "a".repeat(41))], "draft").ok).toBe(false);
  });

  it("reserva: necesita el texto del botón; contacto y consulta se publican tal cual", () => {
    expect(
      parseBlocks([block("booking", { heading: "", text: "", buttonText: "" })], "publish").ok,
    ).toBe(false);
    expect(
      parseBlocks(
        [block("booking", { heading: "", text: "x".repeat(161), buttonText: "Reservar" })],
        "draft",
      ).ok,
    ).toBe(false);
    expect(
      parseBlocks([block("booking", { heading: "", text: "", buttonText: "Reservar" })], "publish")
        .ok,
    ).toBe(true);
    expect(parseBlocks([createBlock("contact"), createBlock("inquiry")], "publish").ok).toBe(true);
    expect(
      parseBlocks([block("inquiry", { heading: "", intro: "x".repeat(201) })], "draft").ok,
    ).toBe(false);
  });

  it("los medios de listas y galerías se encuentran, sin repetir", () => {
    const a = newId();
    const b = newId();
    const c = newId();
    expect(
      blocksMediaIds([
        block("cards", {
          heading: "",
          items: [card({ mediaId: a }), card({ mediaId: a }), card({ mediaId: null })],
        }),
        block("gallery", { heading: "", mediaIds: [b, c] }),
        block("events", { title: "x", body: "", mediaId: c, buttonText: "", buttonTarget: "" }),
        block("faq", { heading: "", sectionRef: "system:account" }),
      ]).sort(),
    ).toEqual([a, b, c].sort());
  });
});

describe("dropMissingMedia", () => {
  const keep = newId();
  const gone = newId();
  const withData = (type: keyof typeof BLOCK_TYPES, data: Record<string, unknown>): Block => ({
    ...createBlock(type),
    data,
  });

  it("deja en null los medios sueltos que ya no existen y conserva los que sí", () => {
    const { blocks, removed } = dropMissingMedia(
      [
        withData("image", { mediaId: gone, caption: "a", linkTarget: "" }),
        withData("image", { mediaId: keep, caption: "b", linkTarget: "" }),
      ],
      new Set([keep]),
    );
    expect(blocks[0].data.mediaId).toBeNull();
    expect(blocks[1].data.mediaId).toBe(keep);
    expect(removed).toBe(1);
  });

  it("quita de las galerías y de los elementos de las listas lo que ya no existe", () => {
    const { blocks, removed } = dropMissingMedia(
      [
        withData("gallery", { heading: "", mediaIds: [keep, gone, gone] }),
        withData("cards", {
          heading: "",
          items: [
            { mediaId: gone, title: "x", text: "", linkTarget: "" },
            { mediaId: keep, title: "y", text: "", linkTarget: "" },
          ],
        }),
      ],
      new Set([keep]),
    );
    expect(blocks[0].data.mediaIds).toEqual([keep]);
    const items = blocks[1].data.items as { mediaId: string | null }[];
    expect(items.map((item) => item.mediaId)).toEqual([null, keep]);
    expect(removed).toBe(3);
  });

  it("no modifica los bloques originales ni toca lo que no son medios", () => {
    const original = withData("text", { heading: "Hola", body: "Texto" });
    const { blocks, removed } = dropMissingMedia([original], new Set());
    expect(removed).toBe(0);
    expect(blocks[0].data).toEqual({ heading: "Hola", body: "Texto" });
    expect(blocks[0]).not.toBe(original);
  });
});

describe("bloques del catálogo (etapa 3, CA7)", () => {
  const products = (data: Record<string, unknown> = {}): Block => ({
    ...createBlock("products"),
    data: { ...BLOCK_TYPES.products.defaults(), productIds: [newId()], ...data },
  });
  const promotions = (data: Record<string, unknown> = {}): Block => ({
    ...createBlock("promotions"),
    data: { ...BLOCK_TYPES.promotions.defaults(), ...data },
  });

  it("precios y packs: de 1 a 8 productos al publicar, hasta 8 en borrador, «desde» o «detalle»", () => {
    expect(parseBlocks([products()], "publish").ok).toBe(true);
    expect(parseBlocks([products({ productIds: [] })], "draft").ok).toBe(true);
    expect(parseBlocks([products({ productIds: [] })], "publish")).toMatchObject({
      ok: false,
      problems: [{ message: "Precios y packs: Elegí al menos un producto" }],
    });
    const nine = Array.from({ length: 9 }, () => newId());
    expect(parseBlocks([products({ productIds: nine })], "draft").ok).toBe(false);
    expect(parseBlocks([products({ priceDisplay: "detail" })], "publish").ok).toBe(true);
    expect(parseBlocks([products({ priceDisplay: "otro" })], "draft").ok).toBe(false);
    expect(parseBlocks([products({ productIds: ["no-es-un-id"] })], "draft").ok).toBe(false);
  });

  it("el botón va con su texto y su link juntos, y el link es seguro", () => {
    expect(parseBlocks([products({ buttonText: "Reservar" })], "publish").ok).toBe(false);
    expect(
      parseBlocks([products({ buttonText: "Reservar", buttonTarget: "/reservar" })], "publish").ok,
    ).toBe(true);
    expect(
      parseBlocks([promotions({ buttonText: "Ver", buttonTarget: "javascript:alert(1)" })], "draft")
        .ok,
    ).toBe(false);
    expect(parseBlocks([promotions()], "publish").ok).toBe(true);
    expect(parseBlocks([promotions({ intro: "x".repeat(161) })], "draft").ok).toBe(false);
  });

  it("no usan medios de la biblioteca (las fotos salen del catálogo)", () => {
    expect(blocksMediaIds([products(), promotions()])).toEqual([]);
  });
});
