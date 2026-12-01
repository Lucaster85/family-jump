import { describe, expect, it } from "vitest";
import { linkTargets, markdownToText, richTextSchema, unsafeLinks } from "./richtext";

describe("links del texto enriquecido", () => {
  it("encuentra los destinos de los links", () => {
    expect(
      linkTargets("Mirá [acá](https://ejemplo.com) o <https://otro.com> y [esto](/reservar)."),
    ).toEqual(["https://ejemplo.com", "/reservar", "https://otro.com"]);
  });

  it("marca como inseguros los peligrosos y deja pasar los buenos", () => {
    expect(unsafeLinks("[a](https://ejemplo.com) [b](/cumples) [c](mailto:a@b.com)")).toEqual([]);
    expect(unsafeLinks("[malo](javascript:alert(1))")).toEqual(["javascript:alert(1"]);
    expect(unsafeLinks("[malo](JaVaScRiPt:alert)")).toHaveLength(1);
    expect(unsafeLinks("[malo](data:text/html;base64,AAAA)")).toHaveLength(1);
    expect(unsafeLinks("[malo](//otro.sitio)")).toHaveLength(1);
    expect(unsafeLinks("[sin https](http://ejemplo.com)")).toHaveLength(1);
    expect(unsafeLinks("<javascript:alert(1)>")).toHaveLength(1);
  });
});

describe("richTextSchema", () => {
  const schema = richTextSchema(50);
  it("acepta texto con formato", () => {
    expect(schema.safeParse("Con **negrita** y [link](https://ejemplo.com)").success).toBe(true);
  });
  it("rechaza vacío, largo excesivo y links peligrosos", () => {
    expect(schema.safeParse("   ").success).toBe(false);
    expect(schema.safeParse("x".repeat(51)).success).toBe(false);
    expect(schema.safeParse("[a](javascript:alert(1))").success).toBe(false);
  });
});

describe("markdownToText", () => {
  it("saca las marcas y deja el texto", () => {
    expect(
      markdownToText("Con **negrita**, _cursiva_ y [un link](https://x.com).\n\n- uno\n- dos"),
    ).toBe("Con negrita, cursiva y un link. uno dos");
  });
});
