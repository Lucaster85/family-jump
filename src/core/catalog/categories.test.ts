import { describe, expect, it } from "vitest";
import {
  buildCategoryTree,
  CatalogError,
  categoryInputSchema,
  checkCategoryPlacement,
  checkReorder,
  isNameTaken,
  nameKey,
  type CategoryRow,
} from "./categories";
import { SEED_BUSINESS_UNITS } from "./fixed-ids";

const row = (over: Partial<CategoryRow> & { id: string }): CategoryRow => ({
  name: over.id,
  parentId: null,
  defaultBusinessUnitId: null,
  position: 1,
  ...over,
});

describe("árbol de categorías (dos niveles)", () => {
  it("arma las categorías de primer nivel con sus subcategorías, en el orden de la lista", () => {
    const tree = buildCategoryTree([
      row({ id: "tienda", name: "Tienda", position: 2 }),
      row({ id: "salto", name: "Salto", position: 1 }),
      row({ id: "pases", name: "Pases", parentId: "salto", position: 2 }),
      row({ id: "entradas", name: "Entradas", parentId: "salto", position: 1 }),
      row({ id: "medias", name: "Medias", parentId: "tienda", position: 1 }),
    ]);
    expect(tree.map((node) => node.name)).toEqual(["Salto", "Tienda"]);
    expect(tree[0].children.map((child) => child.name)).toEqual(["Entradas", "Pases"]);
    expect(tree[1].children.map((child) => child.name)).toEqual(["Medias"]);
  });

  it("con la misma posición, ordena por nombre", () => {
    const tree = buildCategoryTree([
      row({ id: "b", name: "Bebidas" }),
      row({ id: "a", name: "Accesorios" }),
    ]);
    expect(tree.map((node) => node.name)).toEqual(["Accesorios", "Bebidas"]);
  });

  it("una categoría de primer nivel puede tener subcategorías", () => {
    expect(() =>
      checkCategoryPlacement({ parent: { id: "salto", parentId: null }, hasChildren: false }),
    ).not.toThrow();
    expect(() => checkCategoryPlacement({ parent: null, hasChildren: true })).not.toThrow();
  });

  it("no se puede crear una subcategoría de una subcategoría", () => {
    expect(() =>
      checkCategoryPlacement({ parent: { id: "entradas", parentId: "salto" }, hasChildren: false }),
    ).toThrow(/Una subcategoría no puede tener subcategorías/);
  });

  it("una categoría con subcategorías no puede pasar adentro de otra (serían tres niveles)", () => {
    expect(() =>
      checkCategoryPlacement({
        categoryId: "salto",
        parent: { id: "tienda", parentId: null },
        hasChildren: true,
      }),
    ).toThrow(CatalogError);
  });

  it("una categoría no puede estar adentro de sí misma", () => {
    expect(() =>
      checkCategoryPlacement({
        categoryId: "salto",
        parent: { id: "salto", parentId: null },
        hasChildren: false,
      }),
    ).toThrow(/sí misma/);
  });
});

describe("nombres repetidos", () => {
  const siblings = [
    { id: "1", name: "Gastronomía" },
    { id: "2", name: "Tienda" },
  ];

  it("no distingue mayúsculas, acentos ni espacios de más", () => {
    expect(nameKey("  Gastronomía ")).toBe("gastronomia");
    expect(isNameTaken("gastronomia", siblings)).toBe(true);
    expect(isNameTaken("GASTRONOMÍA", siblings)).toBe(true);
    expect(isNameTaken("Tienda  ", siblings)).toBe(true);
    expect(isNameTaken("Salto", siblings)).toBe(false);
  });

  it("al renombrar, el propio nombre no cuenta como repetido", () => {
    expect(isNameTaken("Gastronomia", siblings, "1")).toBe(false);
    expect(isNameTaken("Tienda", siblings, "1")).toBe(true);
  });
});

describe("validación de la entrada", () => {
  it("nombre de 1 a 60 caracteres, sin espacios en los extremos", () => {
    expect(categoryInputSchema.parse({ name: "  Entradas " })).toEqual({
      name: "Entradas",
      parentId: null,
      defaultBusinessUnitId: null,
    });
    expect(categoryInputSchema.safeParse({ name: "   " }).success).toBe(false);
    expect(categoryInputSchema.safeParse({ name: "x".repeat(61) }).success).toBe(false);
    expect(categoryInputSchema.safeParse({ name: "x".repeat(60) }).success).toBe(true);
  });
});

describe("nuevo orden", () => {
  it("acepta la misma lista en otro orden", () => {
    expect(() => checkReorder(["a", "b", "c"], ["c", "a", "b"])).not.toThrow();
  });

  it("rechaza una lista con elementos de más, de menos, ajenos o repetidos", () => {
    expect(() => checkReorder(["a", "b"], ["a"])).toThrow(/La lista cambió/);
    expect(() => checkReorder(["a", "b"], ["a", "b", "c"])).toThrow(CatalogError);
    expect(() => checkReorder(["a", "b"], ["a", "x"])).toThrow(CatalogError);
    expect(() => checkReorder(["a", "b"], ["a", "a"])).toThrow(CatalogError);
  });
});

describe("unidades de negocio iniciales", () => {
  it("son cuatro, con identificadores ULID distintos y posiciones 1 a 4", () => {
    expect(SEED_BUSINESS_UNITS.map((unit) => unit.name)).toEqual([
      "Salto",
      "Tienda",
      "Eventos",
      "Gastronomía",
    ]);
    expect(new Set(SEED_BUSINESS_UNITS.map((unit) => unit.id)).size).toBe(4);
    for (const unit of SEED_BUSINESS_UNITS) expect(unit.id).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
    expect(SEED_BUSINESS_UNITS.map((unit) => unit.position)).toEqual([1, 2, 3, 4]);
  });
});
