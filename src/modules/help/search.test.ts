import { describe, expect, it } from "vitest";
import type { HelpTopic } from "@/content/help";
import { findTopicForScreen, groupByCategory, normalizeText, searchHelp } from "./search";

const topics: HelpTopic[] = [
  {
    id: "horarios",
    category: "Configuración",
    title: "Horarios de apertura",
    keywords: ["semana", "cierre", "abierto"],
    file: "h.md",
    screens: ["/admin/configuracion/horarios"],
  },
  {
    id: "feriados",
    category: "Configuración",
    title: "Feriados y días especiales",
    keywords: ["lunes", "importar feriados"],
    file: "f.md",
    screens: ["/admin/configuracion/feriados-y-dias-especiales"],
  },
  {
    id: "pin",
    category: "Cuenta",
    title: "Operar con PIN",
    keywords: ["tablet", "operador"],
    file: "p.md",
    screens: ["/admin/permisos/[permiso]", "/admin/operador"],
  },
];

describe("buscador de la ayuda", () => {
  it("ignora mayúsculas y acentos: 'horario' encuentra 'Horarios' y 'dia' encuentra 'día'", () => {
    expect(searchHelp(topics, "horario").map((t) => t.id)).toEqual(["horarios"]);
    expect(searchHelp(topics, "HORARIOS").map((t) => t.id)).toEqual(["horarios"]);
    expect(searchHelp(topics, "dia").map((t) => t.id)).toContain("feriados");
    expect(searchHelp(topics, "días").map((t) => t.id)).toEqual(["feriados"]);
    expect(normalizeText("  Configuración ")).toBe("configuracion");
  });

  it("busca también en las palabras clave", () => {
    expect(searchHelp(topics, "tablet").map((t) => t.id)).toEqual(["pin"]);
    expect(searchHelp(topics, "lunes").map((t) => t.id)).toEqual(["feriados"]);
  });

  it("todas las palabras tienen que coincidir, y sin texto devuelve todo", () => {
    expect(searchHelp(topics, "feriados importar").map((t) => t.id)).toEqual(["feriados"]);
    expect(searchHelp(topics, "horarios tablet")).toEqual([]);
    expect(searchHelp(topics, "").map((t) => t.id)).toEqual(["horarios", "feriados", "pin"]);
    expect(searchHelp(topics, "inexistente")).toEqual([]);
  });

  it("los que coinciden en el título van antes que los que coinciden solo en las palabras clave", () => {
    const list: HelpTopic[] = [
      {
        id: "a",
        category: "X",
        title: "Otra cosa",
        keywords: ["horario"],
        file: "a.md",
        screens: [],
      },
      {
        id: "b",
        category: "X",
        title: "Horario del local",
        keywords: [],
        file: "b.md",
        screens: [],
      },
    ];
    expect(searchHelp(list, "horario").map((t) => t.id)).toEqual(["b", "a"]);
  });
});

describe("tema de cada pantalla", () => {
  it("encuentra el tema cuya pantalla coincide con la dirección, incluidas las de segmento variable", () => {
    expect(findTopicForScreen(topics, "/admin/configuracion/horarios")?.id).toBe("horarios");
    expect(findTopicForScreen(topics, "/admin/configuracion/horarios?sede=X")?.id).toBe("horarios");
    expect(findTopicForScreen(topics, "/admin/permisos/staff.manage")?.id).toBe("pin");
    expect(findTopicForScreen(topics, "/admin/otra-pantalla")).toBeUndefined();
    expect(findTopicForScreen(topics, "/admin/configuracion/horarios/extra")).toBeUndefined();
  });

  it("agrupa por categoría conservando el orden", () => {
    expect(groupByCategory(topics).map((g) => [g.category, g.topics.length])).toEqual([
      ["Configuración", 2],
      ["Cuenta", 1],
    ]);
  });
});
