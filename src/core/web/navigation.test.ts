import { describe, expect, it } from "vitest";
import { newId } from "../ids";
import {
  navItemInputSchema,
  navTarget,
  resolveNavigation,
  type NavPage,
  type NavRow,
} from "./navigation";

const page = (over: Partial<NavPage> = {}): NavPage => ({
  id: newId(),
  slug: "cumples",
  isHome: false,
  published: true,
  ...over,
});
const row = (over: Partial<NavRow> = {}): NavRow => ({
  id: newId(),
  location: "header",
  label: "Cumples",
  pageId: null,
  url: "/cumples",
  sortOrder: 0,
  visible: true,
  ...over,
});
const map = (...pages: NavPage[]) => new Map(pages.map((p) => [p.id, p]));

describe("navTarget", () => {
  it("una página publicada lleva a su dirección, y la de inicio a /", () => {
    const normal = page();
    const home = page({ slug: "inicio", isHome: true });
    expect(navTarget({ pageId: normal.id, url: null }, map(normal, home))).toBe("/cumples");
    expect(navTarget({ pageId: home.id, url: null }, map(normal, home))).toBe("/");
  });
  it("una página sin publicar o que ya no existe no lleva a ningún lado", () => {
    const draft = page({ published: false });
    expect(navTarget({ pageId: draft.id, url: null }, map(draft))).toBeNull();
    expect(navTarget({ pageId: newId(), url: null }, map())).toBeNull();
  });
  it("una dirección se acepta solo si es segura", () => {
    expect(navTarget({ pageId: null, url: "/promos" }, map())).toBe("/promos");
    expect(navTarget({ pageId: null, url: "/#contacto" }, map())).toBe("/#contacto");
    expect(navTarget({ pageId: null, url: "https://ejemplo.com/a" }, map())).toBe(
      "https://ejemplo.com/a",
    );
    for (const bad of ["javascript:alert(1)", "//otro.sitio", "http://sin-https.com", "", null])
      expect(navTarget({ pageId: null, url: bad }, map()), String(bad)).toBeNull();
  });
});

describe("resolveNavigation", () => {
  it("devuelve las entradas de la ubicación, en orden, solo las visibles", () => {
    const rows = [
      row({ label: "B", sortOrder: 1, url: "/b" }),
      row({ label: "A", sortOrder: 0, url: "/a" }),
      row({ label: "Oculta", sortOrder: 2, url: "/c", visible: false }),
      row({ label: "Del pie", location: "footer", url: "/d" }),
    ];
    expect(resolveNavigation(rows, "header", map())).toEqual([
      { label: "A", href: "/a" },
      { label: "B", href: "/b" },
    ]);
    expect(resolveNavigation(rows, "footer", map())).toEqual([{ label: "Del pie", href: "/d" }]);
  });
  it("omite las entradas cuyo destino no sirve, sin romper el resto", () => {
    const draft = page({ published: false });
    const live = page({ slug: "vivo" });
    const rows = [
      row({ label: "Borrador", pageId: draft.id, url: null, sortOrder: 0 }),
      row({ label: "Vivo", pageId: live.id, url: null, sortOrder: 1 }),
      row({ label: "Peligro", url: "javascript:alert(1)", sortOrder: 2 }),
    ];
    expect(resolveNavigation(rows, "header", map(draft, live))).toEqual([
      { label: "Vivo", href: "/vivo" },
    ]);
  });
});

describe("navItemInputSchema", () => {
  const input = (over: Record<string, unknown> = {}) => ({
    location: "header",
    label: "Cumples",
    kind: "url",
    pageId: null,
    url: "/cumples",
    ...over,
  });
  it("acepta una entrada a una dirección o a una página", () => {
    expect(navItemInputSchema.safeParse(input()).success).toBe(true);
    expect(
      navItemInputSchema.safeParse(input({ kind: "page", pageId: newId(), url: "" })).success,
    ).toBe(true);
  });
  it("rechaza texto vacío o largo, ubicación inventada, página sin elegir y direcciones peligrosas", () => {
    expect(navItemInputSchema.safeParse(input({ label: "" })).success).toBe(false);
    expect(navItemInputSchema.safeParse(input({ label: "x".repeat(41) })).success).toBe(false);
    expect(navItemInputSchema.safeParse(input({ location: "costado" })).success).toBe(false);
    expect(navItemInputSchema.safeParse(input({ kind: "page", pageId: null })).success).toBe(false);
    expect(navItemInputSchema.safeParse(input({ kind: "page", pageId: "no-es-id" })).success).toBe(
      false,
    );
    for (const bad of ["javascript:alert(1)", "//otro.sitio", "http://x.com", "cumples", ""])
      expect(navItemInputSchema.safeParse(input({ url: bad })).success, bad).toBe(false);
  });
});
