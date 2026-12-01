import { describe, expect, it } from "vitest";
import { RESERVED_SLUGS, isReservedSlug, pageState, slugSchema, slugify } from "./pages";

describe("slugSchema", () => {
  it("acepta minúsculas, números y guiones", () => {
    for (const ok of ["cumples", "como-llegar", "promo-2x1", "a", "a1-b2-c3"])
      expect(slugSchema.safeParse(ok).success, ok).toBe(true);
  });
  it("rechaza mayúsculas, espacios, barras, guiones sobrantes, vacío y largo excesivo", () => {
    for (const bad of [
      "Cumples",
      "mi pagina",
      "a/b",
      "-a",
      "a-",
      "a--b",
      "",
      "ñandú",
      "a_b",
      "../x",
      "x".repeat(81),
    ])
      expect(slugSchema.safeParse(bad).success, bad).toBe(false);
  });
  it("rechaza las direcciones que son rutas del sistema", () => {
    for (const reserved of RESERVED_SLUGS.filter((s) => /^[a-z0-9-]+$/.test(s)))
      expect(slugSchema.safeParse(reserved).success, reserved).toBe(false);
    expect(isReservedSlug("_next")).toBe(true);
    expect(isReservedSlug("cumples")).toBe(false);
  });
});

describe("slugify", () => {
  it("arma la dirección desde el título, sin acentos", () => {
    expect(slugify("¡Cumpleaños y Fiestas!")).toBe("cumpleanos-y-fiestas");
    expect(slugify("  Cómo llegar  ")).toBe("como-llegar");
    expect(slugify("Promo 2x1")).toBe("promo-2x1");
    expect(slugify("???")).toBe("");
  });
  it("corta a 80 sin dejar un guion al final", () => {
    const slug = slugify(`${"a".repeat(79)} bbbb`);
    expect(slug.length).toBeLessThanOrEqual(80);
    expect(slug.endsWith("-")).toBe(false);
  });
});

describe("pageState", () => {
  it("sin publicar, publicada, o publicada con cambios", () => {
    expect(pageState({ status: "draft", hasDraft: true })).toBe("draft");
    expect(pageState({ status: "published", hasDraft: false })).toBe("published");
    expect(pageState({ status: "published", hasDraft: true })).toBe("changed");
  });
});
