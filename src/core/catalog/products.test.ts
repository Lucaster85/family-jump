import { describe, expect, it } from "vitest";
import {
  allowsVariants,
  availableProductTypes,
  checkVariants,
  listPrice,
  newProductSchema,
  priceSchema,
  productDataSchema,
  ProductRuleError,
  skuSchema,
  variantInputSchema,
  variantsLabel,
} from "./products";

const ID = "01M93MMHTAHKT4XHHPZK647ESK";
const base = { name: "Medias", categoryId: ID, businessUnitId: ID, basePrice: "3500" };

describe("precio", () => {
  it("acepta de 0 a 99.999.999,99 con hasta dos decimales y lo guarda con dos", () => {
    expect(priceSchema.parse("3500")).toBe("3500.00");
    expect(priceSchema.parse("0")).toBe("0.00");
    expect(priceSchema.parse("1234.5")).toBe("1234.50");
    expect(priceSchema.parse("99999999.99")).toBe("99999999.99");
  });

  it("rechaza negativos, más de dos decimales, desbordes y texto", () => {
    for (const bad of ["-1", "10.001", "100000000", "1e5", "", "abc", "1,5"])
      expect(priceSchema.safeParse(bad).success, bad).toBe(false);
  });
});

describe("código interno", () => {
  it("es opcional: vacío queda sin código", () => {
    expect(skuSchema.parse("")).toBeNull();
    expect(skuSchema.parse("  MED-01.S ")).toBe("MED-01.S");
  });

  it("solo letras, números, guiones o puntos, hasta 40", () => {
    expect(skuSchema.safeParse("MED 01").success).toBe(false);
    expect(skuSchema.safeParse("MED_01").success).toBe(false);
    expect(skuSchema.safeParse("A".repeat(41)).success).toBe(false);
    expect(skuSchema.safeParse("A".repeat(40)).success).toBe(true);
  });
});

describe("datos del producto", () => {
  it("completa los valores por defecto: IVA 21 %, en el local y no en la web", () => {
    expect(productDataSchema.parse(base)).toMatchObject({
      vatRate: "21",
      sellWeb: false,
      sellPos: true,
      sku: null,
      shortDescription: null,
      description: null,
      imageMediaId: null,
    });
  });

  it("IVA solo de la lista (21 % y 10,5 %)", () => {
    expect(productDataSchema.safeParse({ ...base, vatRate: "10_5" }).success).toBe(true);
    expect(productDataSchema.safeParse({ ...base, vatRate: "27" }).success).toBe(false);
    expect(productDataSchema.safeParse({ ...base, vatRate: "10.5" }).success).toBe(false);
  });

  it("nombre de 1 a 120 y descripción corta hasta 200", () => {
    expect(productDataSchema.safeParse({ ...base, name: " " }).success).toBe(false);
    expect(productDataSchema.safeParse({ ...base, name: "x".repeat(121) }).success).toBe(false);
    expect(
      productDataSchema.safeParse({ ...base, shortDescription: "x".repeat(201) }).success,
    ).toBe(false);
  });

  it("la descripción usa el texto enriquecido de la etapa 1: sin links peligrosos, hasta 4.000", () => {
    expect(
      productDataSchema.parse({ ...base, description: "Incluye **medias** antideslizantes." })
        .description,
    ).toBe("Incluye **medias** antideslizantes.");
    expect(
      productDataSchema.safeParse({ ...base, description: "[clic](javascript:alert(1))" }).success,
    ).toBe(false);
    expect(productDataSchema.safeParse({ ...base, description: "x".repeat(4001) }).success).toBe(
      false,
    );
  });

  it("el tipo se elige al crear, de los cuatro de esta etapa (con receta y gift card todavía no)", () => {
    expect(newProductSchema.safeParse({ ...base, type: "resale" }).success).toBe(true);
    expect(newProductSchema.safeParse({ ...base, type: "recipe" }).success).toBe(false);
    expect(newProductSchema.safeParse({ ...base, type: "gift_card" }).success).toBe(false);
  });
});

describe("variantes", () => {
  it("precio vacío = el del producto", () => {
    expect(variantInputSchema.parse({ name: "S", price: "" })).toEqual({ name: "S", price: null });
    expect(variantInputSchema.parse({ name: "M", price: "4000" })).toEqual({
      name: "M",
      price: "4000.00",
    });
  });

  it("solo en reventa, salto y paquete: un combo se arma con sus grupos", () => {
    expect(allowsVariants("resale")).toBe(true);
    expect(allowsVariants("timed_service")).toBe(true);
    expect(allowsVariants("event_package")).toBe(true);
    expect(allowsVariants("combo")).toBe(false);
    expect(() => checkVariants("combo", [{ name: "S" }])).toThrow(ProductRuleError);
    expect(() => checkVariants("combo", [])).not.toThrow();
  });

  it("hasta 20 y sin nombres repetidos (sin importar mayúsculas ni acentos)", () => {
    const many = Array.from({ length: 21 }, (_, i) => ({ name: `T${i}` }));
    expect(() => checkVariants("resale", many)).toThrow(/hasta 20/);
    expect(() => checkVariants("resale", many.slice(0, 20))).not.toThrow();
    expect(() =>
      checkVariants("event_package", [{ name: "Sala cerrada" }, { name: "SALA CERRADA" }]),
    ).toThrow(/repetida.*modalidad/);
    expect(() => checkVariants("resale", [{ name: "Limón" }, { name: "limon" }])).toThrow(
      /variante/,
    );
  });

  it("en un paquete se llaman modalidades", () => {
    expect(variantsLabel("event_package").plural).toBe("Modalidades");
    expect(variantsLabel("resale").plural).toBe("Variantes");
  });
});

describe("tipos con módulo", () => {
  it("salto solo con reservas y paquete solo con eventos", async () => {
    const on = (keys: string[]) => async (key: string) => keys.includes(key);
    expect(await availableProductTypes(on([]))).toEqual(["resale", "combo"]);
    expect(await availableProductTypes(on(["bookings"]))).toEqual([
      "resale",
      "combo",
      "timed_service",
    ]);
    expect(await availableProductTypes(on(["bookings", "events"]))).toEqual([
      "resale",
      "combo",
      "timed_service",
      "event_package",
    ]);
  });
});

describe("precio para la lista", () => {
  it("sin variantes con otro precio, el base", () => {
    expect(listPrice("3500.00", [])).toEqual({ price: "3500.00", from: false });
    expect(listPrice("3500.00", [{ price: null, isActive: true }])).toEqual({
      price: "3500.00",
      from: false,
    });
  });

  it("con variantes de otro precio, «Desde» el menor (solo las activas)", () => {
    expect(
      listPrice("3500.00", [
        { price: "4000.00", isActive: true },
        { price: "3000.00", isActive: true },
      ]),
    ).toEqual({ price: "3000.00", from: true });
    expect(listPrice("3500.00", [{ price: "4000.00", isActive: true }])).toEqual({
      price: "3500.00",
      from: true,
    });
    expect(listPrice("3500.00", [{ price: "1000.00", isActive: false }])).toEqual({
      price: "3500.00",
      from: false,
    });
  });
});
