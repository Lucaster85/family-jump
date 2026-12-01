import { describe, expect, it } from "vitest";
import { normalizeText } from "../text";
import {
  allTags,
  embedUrl,
  filterMedia,
  normalizeTags,
  parseVideoUrl,
  watchUrl,
  type MediaItemView,
} from "./media";

describe("parseVideoUrl", () => {
  it("reconoce los formatos de YouTube", () => {
    const id = "dQw4w9WgXcQ";
    for (const url of [
      `https://www.youtube.com/watch?v=${id}`,
      `https://youtube.com/watch?v=${id}&t=42s&list=abc`,
      `https://m.youtube.com/watch?v=${id}`,
      `https://youtu.be/${id}`,
      `https://youtu.be/${id}?si=xyz`,
      `https://www.youtube.com/embed/${id}`,
      `https://www.youtube.com/shorts/${id}`,
      `https://www.youtube.com/live/${id}`,
      `  https://www.youtube.com/watch?v=${id}  `,
    ]) {
      expect(parseVideoUrl(url), url).toEqual({ provider: "youtube", id });
    }
  });

  it("reconoce los formatos de Vimeo", () => {
    for (const url of [
      "https://vimeo.com/76979871",
      "https://www.vimeo.com/76979871",
      "https://player.vimeo.com/video/76979871?h=abc",
    ]) {
      expect(parseVideoUrl(url), url).toEqual({ provider: "vimeo", id: "76979871" });
    }
  });

  it("rechaza todo lo demás: otros sitios, http, HTML, javascript y datos mal formados", () => {
    for (const bad of [
      "",
      "no es una dirección",
      "http://www.youtube.com/watch?v=dQw4w9WgXcQ",
      "https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ",
      "https://evil.com/watch?v=dQw4w9WgXcQ",
      "https://www.youtube.com/watch?v=corto",
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ<script>",
      "https://www.youtube.com/playlist?list=PL123",
      "https://www.youtube.com/",
      "https://youtu.be/",
      "https://vimeo.com/channels/staffpicks",
      "https://vimeo.com/abc",
      "https://user:pass@www.youtube.com/watch?v=dQw4w9WgXcQ",
      "javascript:alert(1)",
      '<iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe>',
      "data:text/html,<script>alert(1)</script>",
    ]) {
      expect(parseVideoUrl(bad), bad).toBeNull();
    }
  });
});

describe("embedUrl y watchUrl", () => {
  it("arman la dirección desde el identificador, y rechazan identificadores raros", () => {
    expect(embedUrl("youtube", "dQw4w9WgXcQ")).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    );
    expect(embedUrl("vimeo", "76979871")).toBe("https://player.vimeo.com/video/76979871");
    expect(() => embedUrl("youtube", 'x"><script>')).toThrow();
    expect(() => embedUrl("vimeo", "../etc")).toThrow();
    expect(watchUrl("youtube", "dQw4w9WgXcQ")).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    expect(watchUrl("vimeo", "76979871")).toBe("https://vimeo.com/76979871");
  });
});

describe("normalizeTags", () => {
  it("separa por coma, saca vacíos y repetidos sin importar mayúsculas", () => {
    expect(normalizeTags("cumples, verano ,  CUMPLES, , Fiesta  grande")).toEqual([
      "cumples",
      "verano",
      "Fiesta grande",
    ]);
    expect(normalizeTags(["a", "A", " b "])).toEqual(["a", "b"]);
  });
  it("corta el largo de cada etiqueta y la cantidad", () => {
    expect(normalizeTags("x".repeat(80))[0]).toHaveLength(40);
    expect(normalizeTags(Array.from({ length: 30 }, (_, i) => `t${i}`))).toHaveLength(10);
  });
});

describe("filterMedia y allTags", () => {
  const item = (over: Partial<MediaItemView> & { id: string }): MediaItemView => ({
    kind: "image",
    altText: "",
    tags: [],
    thumbnailUrl: null,
    fullUrl: null,
    sources: [],
    width: null,
    height: null,
    provider: null,
    externalId: null,
    ...over,
  });
  const items = [
    item({ id: "1", altText: "Chicos saltando en el verano", tags: ["Cumples", "verano"] }),
    item({ id: "2", altText: "Fachada", tags: ["local"] }),
    item({ id: "3", kind: "video_embed", altText: "Recorrido del local", tags: ["local"] }),
  ];

  it("busca por descripción y etiquetas, ignorando mayúsculas y acentos", () => {
    expect(filterMedia(items, { query: "SALTANDO" }, normalizeText).map((i) => i.id)).toEqual([
      "1",
    ]);
    expect(filterMedia(items, { query: "cumples" }, normalizeText).map((i) => i.id)).toEqual(["1"]);
    expect(
      filterMedia(items, { query: "recorrido local" }, normalizeText).map((i) => i.id),
    ).toEqual(["3"]);
  });
  it("filtra por etiqueta y por clase", () => {
    expect(filterMedia(items, { tag: "LOCAL" }, normalizeText).map((i) => i.id)).toEqual([
      "2",
      "3",
    ]);
    expect(filterMedia(items, { kind: "video_embed" }, normalizeText).map((i) => i.id)).toEqual([
      "3",
    ]);
    expect(filterMedia(items, {}, normalizeText)).toHaveLength(3);
  });
  it("junta las etiquetas en uso sin repetir", () => {
    expect(allTags(items)).toEqual(["Cumples", "local", "verano"]);
  });
});
