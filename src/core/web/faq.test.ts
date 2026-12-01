import { describe, expect, it } from "vitest";
import {
  fillTemplate,
  mergeFaq,
  publicFaq,
  searchFaq,
  templateTokens,
  type FaqItemRow,
  type FaqSectionRow,
  type SystemFaq,
} from "./faq";
import { markdownToText } from "./richtext";

const systemSections = [{ key: "account", name: "Cuenta" }];
const systemItems: SystemFaq[] = [
  { key: "a.one", section: "account", question: "¿Cómo entro?", answer: "Con **Google**." },
  { key: "a.two", section: "account", question: "¿Cómo creo un usuario?", answer: "Con email." },
];
const section = (over: Partial<FaqSectionRow> & { id: string }): FaqSectionRow => ({
  systemKey: null,
  name: "Sección",
  sortOrder: 0,
  visible: true,
  ...over,
});
const item = (over: Partial<FaqItemRow> & { id: string; faqSectionId: string }): FaqItemRow => ({
  systemKey: null,
  question: null,
  answer: null,
  sortOrder: 0,
  visible: true,
  ...over,
});

describe("fillTemplate", () => {
  it("completa los marcadores y deja vacío el que no conoce", () => {
    expect(
      fillTemplate("Hola {{name}} y {{ other }}, {{missing}}.", { name: "Ana", other: "Beto" }),
    ).toBe("Hola Ana y Beto, .");
    expect(templateTokens("{{a}} y {{ b }} y {{a}}")).toEqual(["a", "b", "a"]);
  });
});

describe("mergeFaq", () => {
  it("sin ninguna fila: las preguntas nuestras van en su sección, visibles y en el orden del código", () => {
    const merged = mergeFaq({ systemSections, systemItems, sections: [], items: [] });
    expect(merged).toHaveLength(1);
    expect(merged[0].name).toBe("Cuenta");
    expect(merged[0].entries.map((e) => e.question)).toEqual([
      "¿Cómo entro?",
      "¿Cómo creo un usuario?",
    ]);
    expect(merged[0].entries.every((e) => e.visible && e.source === "system")).toBe(true);
  });

  it("el local ordena todas mezcladas: manda sort_order, sin importar de quién son", () => {
    const sections = [section({ id: "S1", systemKey: "account", name: "Cuenta" })];
    const items = [
      item({ id: "I1", faqSectionId: "S1", systemKey: "a.one", sortOrder: 2 }),
      item({ id: "I2", faqSectionId: "S1", question: "¿Torta?", answer: "Sí.", sortOrder: 0 }),
      item({ id: "I3", faqSectionId: "S1", systemKey: "a.two", sortOrder: 1 }),
    ];
    const [result] = mergeFaq({ systemSections, systemItems, sections, items });
    expect(result.entries.map((e) => e.question)).toEqual([
      "¿Torta?",
      "¿Cómo creo un usuario?",
      "¿Cómo entro?",
    ]);
    expect(result.entries.map((e) => e.source)).toEqual(["local", "system", "system"]);
  });

  it("una pregunta nuestra nueva (sin fila) aparece al final de su sección", () => {
    const sections = [section({ id: "S1", systemKey: "account", name: "Cuenta" })];
    const items = [item({ id: "I1", faqSectionId: "S1", systemKey: "a.one", sortOrder: 5 })];
    const [result] = mergeFaq({ systemSections, systemItems, sections, items });
    expect(result.entries.map((e) => e.systemKey)).toEqual(["a.one", "a.two"]);
  });

  it("el texto de las nuestras sale del código, aunque la fila tenga otro", () => {
    const sections = [section({ id: "S1", systemKey: "account" })];
    const items = [
      item({
        id: "I1",
        faqSectionId: "S1",
        systemKey: "a.one",
        question: "VIEJA",
        answer: "VIEJA",
      }),
    ];
    const [result] = mergeFaq({ systemSections, systemItems, sections, items });
    expect(result.entries[0].question).toBe("¿Cómo entro?");
  });

  it("una pregunta nuestra que el sistema ya no trae (o no corresponde) desaparece", () => {
    const sections = [section({ id: "S1", systemKey: "account" })];
    const items = [item({ id: "I9", faqSectionId: "S1", systemKey: "a.retired" })];
    const [result] = mergeFaq({ systemSections, systemItems, sections, items });
    expect(result.entries.map((e) => e.systemKey)).toEqual(["a.one", "a.two"]);
  });

  it("el local ordena las secciones y agrega las suyas", () => {
    const sections = [
      section({ id: "S2", name: "Cumpleaños", sortOrder: 0 }),
      section({ id: "S1", systemKey: "account", name: "Mi cuenta", sortOrder: 1 }),
    ];
    const result = mergeFaq({ systemSections, systemItems, sections, items: [] });
    expect(result.map((s) => s.name)).toEqual(["Cumpleaños", "Mi cuenta"]);
  });
});

describe("publicFaq", () => {
  it("saca lo oculto y las secciones que quedan vacías", () => {
    const sections = [
      section({ id: "S1", systemKey: "account", name: "Cuenta" }),
      section({ id: "S2", name: "Oculta", visible: false, sortOrder: 1 }),
      section({ id: "S3", name: "Vacía", sortOrder: 2 }),
    ];
    const items = [
      item({ id: "I1", faqSectionId: "S1", systemKey: "a.one", visible: false }),
      item({ id: "I2", faqSectionId: "S2", question: "x", answer: "y" }),
    ];
    const result = publicFaq(mergeFaq({ systemSections, systemItems, sections, items }));
    expect(result.map((s) => s.name)).toEqual(["Cuenta"]);
    expect(result[0].entries.map((e) => e.systemKey)).toEqual(["a.two"]);
  });
});

describe("searchFaq", () => {
  const sections = mergeFaq({
    systemSections,
    systemItems: [
      ...systemItems,
      {
        key: "x",
        section: "account",
        question: "Reprogramar o cancelar",
        answer: "Podés cambiar el **día**.",
      },
    ],
    sections: [],
    items: [],
  });

  it("ignora mayúsculas y acentos y busca también en la respuesta", () => {
    expect(searchFaq(sections, "REPROGRAMAR", markdownToText)[0].entries).toHaveLength(1);
    expect(searchFaq(sections, "cambiar dia", markdownToText)[0].entries[0].question).toBe(
      "Reprogramar o cancelar",
    );
    expect(searchFaq(sections, "como", markdownToText)[0].entries).toHaveLength(2);
  });

  it("sin coincidencias no deja secciones, y sin texto devuelve todo", () => {
    expect(searchFaq(sections, "zzz", markdownToText)).toEqual([]);
    expect(searchFaq(sections, "  ", markdownToText)).toHaveLength(1);
  });
});
