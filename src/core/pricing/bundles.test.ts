import { describe, expect, it } from "vitest";
import { BundleError, resolveBundleSelection, type BundleGroupData } from "./bundles";

const option = (
  id: string,
  over: Partial<BundleGroupData["options"][number]> = {},
): BundleGroupData["options"][number] => ({
  id,
  productId: `prod-${id}`,
  productVariantId: null,
  quantity: "1.000",
  quantityBasis: "per_person",
  surcharge: "0.00",
  isDefault: false,
  ...over,
});

// Ejemplo de la sección 4.4 del plan: paquete "Cumple Jump" por persona, 15 invitados.
const cumple: BundleGroupData[] = [
  {
    id: "comida",
    name: "Comida",
    minChoices: 1,
    maxChoices: 1,
    options: [
      option("pizza", { isDefault: true }),
      option("hamburguesa", { surcharge: "1500.00" }),
    ],
  },
  {
    id: "animacion",
    name: "Animación",
    minChoices: 1,
    maxChoices: 1,
    options: [option("animador", { quantityBasis: "per_event", isDefault: true })],
  },
  {
    id: "extras",
    name: "Extras",
    minChoices: 0,
    maxChoices: 2,
    options: [
      option("extension", { quantityBasis: "per_event", surcharge: "40000.00" }),
      option("medias", { quantityBasis: "per_person", surcharge: "3000.00" }),
    ],
  },
];

describe("resolveBundleSelection", () => {
  it("el ejemplo del plan: hamburguesa y la extensión, 15 invitados", () => {
    const result = resolveBundleSelection({
      groups: cumple,
      selections: { comida: ["hamburguesa"], extras: ["extension"] },
      persons: 15,
    });
    expect(result.unitSurcharge).toBe("1500.00");
    expect(result.eventSurcharge).toBe("40000.00");
    expect(result.components).toEqual([
      { productId: "prod-hamburguesa", productVariantId: null, quantity: "15.000" },
      { productId: "prod-animador", productVariantId: null, quantity: "1.000" },
      { productId: "prod-extension", productVariantId: null, quantity: "1.000" },
    ]);
  });

  it("sin elección, usa las opciones por defecto", () => {
    const result = resolveBundleSelection({ groups: cumple, persons: 10 });
    expect(result).toEqual({
      unitSurcharge: "0.00",
      eventSurcharge: "0.00",
      components: [
        { productId: "prod-pizza", productVariantId: null, quantity: "10.000" },
        { productId: "prod-animador", productVariantId: null, quantity: "1.000" },
      ],
    });
  });

  it("los recargos por persona se suman al precio por persona; los por evento, una vez", () => {
    const result = resolveBundleSelection({
      groups: cumple,
      selections: { comida: ["hamburguesa"], extras: ["medias", "extension"] },
      persons: 12,
    });
    expect(result.unitSurcharge).toBe("4500.00");
    expect(result.eventSurcharge).toBe("40000.00");
  });

  it("combo por unidad: multiplica por las unidades del combo", () => {
    const combo: BundleGroupData[] = [
      {
        id: "salto",
        name: "Salto",
        minChoices: 1,
        maxChoices: 1,
        options: [option("salto", { quantityBasis: "per_unit", isDefault: true })],
      },
      {
        id: "medias",
        name: "Medias",
        minChoices: 1,
        maxChoices: 1,
        options: [
          option("medias", { quantityBasis: "per_unit", quantity: "2.000", isDefault: true }),
        ],
      },
    ];
    expect(resolveBundleSelection({ groups: combo, units: 3 }).components).toEqual([
      { productId: "prod-salto", productVariantId: null, quantity: "3.000" },
      { productId: "prod-medias", productVariantId: null, quantity: "6.000" },
    ]);
  });

  it("falta elegir: sin elección ni opciones por defecto que alcancen el mínimo", () => {
    const groups = cumple.map((g) =>
      g.id === "comida" ? { ...g, options: g.options.map((o) => ({ ...o, isDefault: false })) } : g,
    );
    expect(() => resolveBundleSelection({ groups, persons: 10 })).toThrow("Falta elegir Comida.");
  });

  it("rechaza una opción de otro grupo, una repetida, de más, o un grupo ajeno", () => {
    const run = (selections: Record<string, string[]>) => () =>
      resolveBundleSelection({ groups: cumple, selections, persons: 10 });
    expect(run({ comida: ["animador"] })).toThrow(BundleError);
    expect(run({ extras: ["medias", "medias"] })).toThrow(/repetida/);
    expect(run({ comida: ["pizza", "hamburguesa"] })).toThrow(/una opción/);
    expect(run({ otro: ["pizza"] })).toThrow(/no es de este producto/);
  });

  it("no usa grupos ni opciones archivados", () => {
    const groups = cumple.map((g) =>
      g.id === "comida"
        ? {
            ...g,
            options: g.options.map((o) => (o.id === "pizza" ? { ...o, archived: true } : o)),
          }
        : g.id === "extras"
          ? { ...g, archived: true }
          : g,
    );
    expect(() =>
      resolveBundleSelection({ groups, selections: { comida: ["pizza"] }, persons: 1 }),
    ).toThrow(BundleError);
    expect(() =>
      resolveBundleSelection({ groups, selections: { extras: ["extension"] }, persons: 1 }),
    ).toThrow(/no es de este producto/);
  });
});
