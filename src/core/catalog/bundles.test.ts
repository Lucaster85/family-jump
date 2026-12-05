import { describe, expect, it } from "vitest";
import {
  allowedBases,
  BundleRuleError,
  bundleOptionInputSchema,
  checkGroupChoices,
  choicesLabel,
  describeBundle,
  describeOption,
  optionProductTypes,
  quantitySchema,
  type GroupSummary,
} from "./bundles";

const ID = "01M93MMHTAHKT4XHHPZK647ESK";

describe("armado de un combo o paquete", () => {
  it("mínimo y máximo: 0 ≤ mínimo ≤ máximo ≤ opciones, y máximo al menos 1", () => {
    const base = { name: "Bebida", optionCount: 3, defaultCount: 1 };
    expect(() => checkGroupChoices({ ...base, minChoices: 1, maxChoices: 1 })).not.toThrow();
    expect(() => checkGroupChoices({ ...base, minChoices: 0, maxChoices: 3 })).not.toThrow();
    expect(() => checkGroupChoices({ ...base, minChoices: 2, maxChoices: 1 })).toThrow(/mínimo/);
    expect(() => checkGroupChoices({ ...base, minChoices: 0, maxChoices: 0 })).toThrow(
      BundleRuleError,
    );
    // Un grupo con mínimo mayor que sus opciones no se guarda.
    expect(() => checkGroupChoices({ ...base, minChoices: 4, maxChoices: 4 })).toThrow(
      /tiene 3 opciones/,
    );
    expect(() =>
      checkGroupChoices({ ...base, minChoices: 1, maxChoices: 1, defaultCount: 2 }),
    ).toThrow(/por defecto/);
  });

  it("qué puede ir adentro: en un combo, productos y saltos; en un paquete, además combos", () => {
    expect(optionProductTypes("combo")).toEqual(["resale", "timed_service"]);
    expect(optionProductTypes("event_package")).toEqual(["resale", "timed_service", "combo"]);
    expect(allowedBases("combo")).toEqual(["per_unit"]);
    expect(allowedBases("event_package")).toEqual(["per_person", "per_event"]);
  });

  it("cantidad de 0,001 a 9.999 con tres decimales; recargo de 0 a 99.999.999,99", () => {
    expect(quantitySchema.parse("1")).toBe("1.000");
    expect(quantitySchema.parse("0.25")).toBe("0.250");
    for (const bad of ["0", "0.0001", "10000", "-1", "abc"])
      expect(quantitySchema.safeParse(bad).success, bad).toBe(false);
    const parsed = bundleOptionInputSchema.parse({
      productId: ID,
      quantity: "2",
      quantityBasis: "per_event",
    });
    expect(parsed).toMatchObject({ surcharge: "0.00", isDefault: false, productVariantId: null });
    // La pantalla manda el recargo vacío cuando no hay.
    expect(
      bundleOptionInputSchema.parse({
        productId: ID,
        quantity: "1",
        quantityBasis: "per_unit",
        surcharge: "",
      }).surcharge,
    ).toBe("0.00");
    expect(
      bundleOptionInputSchema.safeParse({
        productId: ID,
        quantity: "1",
        quantityBasis: "per_event",
        surcharge: "100000000",
      }).success,
    ).toBe(false);
  });
});

describe("el contenido en palabras", () => {
  const opt = (productName: string, over: Partial<GroupSummary["options"][number]> = {}) => ({
    productName,
    quantity: "1.000",
    quantityBasis: "per_person" as const,
    surcharge: "0.00",
    isDefault: false,
    ...over,
  });
  const groups: GroupSummary[] = [
    {
      name: "Principal",
      minChoices: 1,
      maxChoices: 1,
      options: [opt("Pizza"), opt("Hamburguesa"), opt("Panchos")],
    },
    {
      name: "Animación",
      minChoices: 1,
      maxChoices: 1,
      options: [opt("animador", { quantityBasis: "per_event" })],
    },
    {
      name: "Extras",
      minChoices: 0,
      maxChoices: 2,
      options: [opt("Extensión"), opt("Medias")],
    },
  ];

  it("arma la frase del resumen", () => {
    expect(describeBundle(groups, "event_package")).toBe(
      "Elegí 1 principal entre 3 · Incluye 1 animador por evento · Hasta 2 extras",
    );
    expect(
      describeBundle(
        [{ name: "Bebida", minChoices: 1, maxChoices: 2, options: [opt("Agua"), opt("Gaseosa")] }],
        "combo",
      ),
    ).toBe("Elegí de 1 a 2 bebida entre 2");
  });

  it("cada grupo dice cuántas se eligen, y uno de una opción 1 y 1 es «Incluido»", () => {
    expect(choicesLabel(groups[0])).toBe("Elegir 1");
    expect(choicesLabel(groups[1])).toBe("Incluido");
    expect(choicesLabel(groups[2])).toBe("Hasta 2");
    expect(choicesLabel({ minChoices: 1, maxChoices: 2, options: groups[2].options })).toBe(
      "Elegir de 1 a 2",
    );
  });

  it("cada opción con su cantidad, su base (en paquetes) y su recargo", () => {
    expect(describeOption(opt("Hamburguesa", { surcharge: "1500.00" }), "event_package")).toBe(
      "1 Hamburguesa por persona (+$ 1.500)",
    );
    expect(
      describeOption(opt("Medias", { quantity: "2.500", quantityBasis: "per_unit" }), "combo"),
    ).toBe("2,5 Medias");
  });
});
