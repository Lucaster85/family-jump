import { describe, expect, it } from "vitest";
import { templateTokens } from "@/core/web/faq";
import { unsafeLinks } from "@/core/web/richtext";
import { FAQ_TOKENS, SYSTEM_FAQ, SYSTEM_FAQ_SECTIONS } from "./index";

describe("preguntas frecuentes del sistema", () => {
  it("las claves no se repiten y cada pregunta pertenece a una sección que existe", () => {
    const keys = SYSTEM_FAQ.map((faq) => faq.key);
    expect(new Set(keys).size).toBe(keys.length);
    const sections = new Set(SYSTEM_FAQ_SECTIONS.map((section) => section.key));
    expect(sections.size).toBe(SYSTEM_FAQ_SECTIONS.length);
    for (const faq of SYSTEM_FAQ) expect(sections.has(faq.section), faq.key).toBe(true);
  });

  it("los marcadores que usan existen y los links son seguros", () => {
    for (const faq of SYSTEM_FAQ) {
      for (const token of templateTokens(faq.answer))
        expect(Object.keys(FAQ_TOKENS), `${faq.key}: {{${token}}}`).toContain(token);
      expect(unsafeLinks(faq.answer), faq.key).toEqual([]);
      expect(faq.question.length).toBeLessThanOrEqual(300);
      expect(faq.key.length).toBeLessThanOrEqual(80);
    }
  });
});
