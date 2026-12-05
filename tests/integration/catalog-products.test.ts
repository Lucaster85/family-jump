import { asc, eq } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import { createProduct, newProductSchema, SEED_BUSINESS_UNITS } from "../../src/core/catalog";
import {
  productPriceHistory,
  products,
  productVariants,
  roles,
  staffMembers,
} from "../../src/core/db/schema";
import { withTransaction } from "../../src/core/db/transaction";
import { newId } from "../../src/core/ids";
import { runLookup } from "../../src/core/lookups";
import "../../src/core/lookups/definitions";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import { cachedContent, setContentCacheTtl } from "../../src/core/web/content-cache";
import {
  archiveBusinessUnitAction,
  archiveCategoryAction,
  saveCategoryAction,
} from "../../src/modules/catalog/actions/category-actions";
import {
  archiveProductAction,
  archiveVariantAction,
  createProductAction,
  reorderProductsAction,
  reorderVariantsAction,
  restoreProductAction,
  saveVariantAction,
  setVariantActiveAction,
  updateProductAction,
} from "../../src/modules/catalog/actions/product-actions";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import { createTestDb, truncateAll } from "../helpers/db";

// Productos y variantes (plan de la etapa 3, paso CA2).
const testDb = createTestDb();
const { db } = testDb;
let session: StaffSession | null = null;
let modules: string[] = [];
let keys = 0;

const [SALTO, TIENDA, EVENTOS] = SEED_BUSINESS_UNITS.map((unit) => unit.id);

async function as(roleKey: string) {
  const id = newId();
  const [role] = await db.select({ id: roles.id }).from(roles).where(eq(roles.key, roleKey));
  await db
    .insert(staffMembers)
    .values({ id, firstName: roleKey, lastName: "Prueba", roleId: role.id });
  session = {
    staffMemberId: id,
    userId: newId(),
    isSuperadmin: false,
    method: "password",
    locationIds: [],
  };
}

beforeEach(async () => {
  await truncateAll(testDb);
  await applyPermissionDefaults(db);
  setContentCacheTtl(0);
  session = null;
  modules = [];
  setActionRuntime({
    getDb: () => db,
    getStaffSession: async () => session,
    getCustomerSession: async () => null,
    getAuthContext: (s): AuthContext => ({
      session: s,
      getPermissions: (id) => getEffectivePermissions(db, id),
      isModuleEnabled: async (key) => modules.includes(key),
    }),
    getClientIp: async () => "127.0.0.1",
  });
});
afterEach(() => setContentCacheTtl(0));
afterAll(async () => {
  setActionRuntime();
  await testDb.pool.end();
});

async function category(name: string, unit: string | null = null) {
  const result = await saveCategoryAction({
    category: { name, parentId: null, defaultBusinessUnitId: unit },
  });
  if (!result.ok) throw new Error(result.message);
  return result.data.id;
}

function socks(categoryId: string, over: Record<string, unknown> = {}) {
  return {
    type: "resale" as const,
    name: "Medias",
    categoryId,
    businessUnitId: TIENDA,
    basePrice: "3500",
    sellWeb: true,
    sellPos: true,
    variants: [
      { name: "S", price: "" },
      { name: "M", price: "" },
      { name: "L", price: "" },
    ],
    ...over,
  };
}

async function create(product: Record<string, unknown>) {
  return createProductAction(
    { product: product as never },
    { idempotencyKey: `clave-${Date.now()}-${keys++}` },
  );
}

async function createOk(product: Record<string, unknown>) {
  const result = await create(product);
  if (!result.ok) throw new Error(result.message);
  return result.data.id;
}

const history = (productId: string) =>
  db
    .select({
      change: productPriceHistory.change,
      price: productPriceHistory.price,
      summary: productPriceHistory.summary,
    })
    .from(productPriceHistory)
    .where(eq(productPriceHistory.productId, productId))
    .orderBy(asc(productPriceHistory.createdAt), asc(productPriceHistory.id));

const variantsOf = (productId: string) =>
  db
    .select()
    .from(productVariants)
    .where(eq(productVariants.productId, productId))
    .orderBy(asc(productVariants.position));

describe("alta de un producto con variantes", () => {
  it("carga «Medias» (Tienda, $3.500, talles S, M y L, en la web y en el local) y la primera fila del historial", async () => {
    await as("admin");
    const store = await category("Tienda", TIENDA);
    const id = await createOk(socks(store));
    const [row] = await db.select().from(products).where(eq(products.id, id));
    expect(row).toMatchObject({
      name: "Medias",
      type: "resale",
      categoryId: store,
      businessUnitId: TIENDA,
      basePrice: "3500.00",
      vatRate: "21",
      sku: null,
      sellWeb: true,
      sellPos: true,
      archivedAt: null,
    });
    expect((await variantsOf(id)).map((v) => [v.name, v.price, v.isActive])).toEqual([
      ["S", null, true],
      ["M", null, true],
      ["L", null, true],
    ]);
    expect(await history(id)).toEqual([
      { change: "base", price: "3500.00", summary: "Precio base" },
    ]);
    expect(row.createdBy).toBe(session?.staffMemberId);
  });

  it("si la carga se corta a mitad, no queda nada: ni producto, ni variantes, ni historial", async () => {
    await as("admin");
    const store = await category("Tienda", TIENDA);
    await expect(
      withTransaction(
        async (tx) => {
          await createProduct(tx, newProductSchema.parse(socks(store)), {
            types: ["resale"],
            cms: false,
          });
          throw new Error("corte a propósito");
        },
        { db },
      ),
    ).rejects.toThrow("corte a propósito");
    expect(await db.select().from(products)).toHaveLength(0);
    expect(await db.select().from(productVariants)).toHaveLength(0);
    expect(await db.select().from(productPriceHistory)).toHaveLength(0);
  });

  it("variantes repetidas o en un combo: no se guarda nada", async () => {
    await as("admin");
    const store = await category("Tienda", TIENDA);
    expect(
      await create(
        socks(store, {
          variants: [
            { name: "Talle M", price: "" },
            { name: "talle m", price: "" },
          ],
        }),
      ),
    ).toMatchObject({ ok: false, code: "duplicate_variant" });
    expect(await create(socks(store, { type: "combo" }))).toMatchObject({
      ok: false,
      code: "variants_not_allowed",
    });
    expect(await db.select().from(products)).toHaveLength(0);
  });

  it("es idempotente: el mismo formulario mandado dos veces crea un solo producto", async () => {
    await as("admin");
    const store = await category("Tienda", TIENDA);
    const options = { idempotencyKey: "una-sola-clave" };
    const first = await createProductAction({ product: socks(store) as never }, options);
    const second = await createProductAction({ product: socks(store) as never }, options);
    expect(first).toMatchObject({ ok: true });
    expect(second).toEqual(first);
    expect(await db.select().from(products)).toHaveLength(1);
  });

  it("valida categoría y unidad no archivadas, código único e imagen solo de la biblioteca", async () => {
    await as("admin");
    const store = await category("Tienda", TIENDA);
    const old = await category("Vieja");
    await archiveCategoryAction({ id: old });
    expect(await create(socks(old))).toMatchObject({ ok: false, code: "category_not_found" });

    await createOk(socks(store, { name: "Medias", sku: "MED-01" }));
    expect(await create(socks(store, { name: "Otra", sku: "med-01" }))).toMatchObject({
      ok: false,
      code: "duplicate_sku",
    });
    // Dos productos sin código conviven.
    await createOk(socks(store, { name: "Sin código 1" }));
    await createOk(socks(store, { name: "Sin código 2" }));

    // Sin el módulo de la web, la imagen se ignora; con el módulo, tiene que existir.
    const withImage = await createOk(socks(store, { name: "Con foto", imageMediaId: newId() }));
    const [row] = await db.select().from(products).where(eq(products.id, withImage));
    expect(row.imageMediaId).toBeNull();
    modules = ["cms"];
    expect(await create(socks(store, { name: "Foto rota", imageMediaId: newId() }))).toMatchObject({
      ok: false,
      code: "image_not_found",
    });
  });
});

describe("historial de precios", () => {
  it("el talle M a $4.000 queda en el historial; guardar sin cambiar el precio no agrega nada", async () => {
    await as("admin");
    const store = await category("Tienda", TIENDA);
    const id = await createOk(socks(store));
    const m = (await variantsOf(id)).find((v) => v.name === "M")!;

    expect(
      await saveVariantAction({ productId: id, id: m.id, variant: { name: "M", price: "4000" } }),
    ).toMatchObject({ ok: true });
    // Mismo precio (escrito distinto): no suma.
    await saveVariantAction({ productId: id, id: m.id, variant: { name: "M", price: "4000.00" } });
    // Renombrar sin tocar el precio: no suma.
    await saveVariantAction({
      productId: id,
      id: m.id,
      variant: { name: "Talle M", price: "4000" },
    });
    // Volver a usar el precio del producto: suma, sin precio.
    await saveVariantAction({ productId: id, id: m.id, variant: { name: "Talle M", price: "" } });

    const data = {
      name: "Medias",
      categoryId: store,
      businessUnitId: TIENDA,
      basePrice: "3500.00",
      sellWeb: true,
    };
    await updateProductAction({ id, product: data });
    await updateProductAction({ id, product: { ...data, name: "Medias antideslizantes" } });
    await updateProductAction({ id, product: { ...data, basePrice: "3800" } });

    expect(await history(id)).toEqual([
      { change: "base", price: "3500.00", summary: "Precio base" },
      { change: "variant", price: "4000.00", summary: "M" },
      { change: "variant", price: null, summary: "Talle M" },
      { change: "base", price: "3800.00", summary: "Precio base" },
    ]);
  });

  it("una variante nueva con precio propio también deja su fila", async () => {
    await as("admin");
    const store = await category("Tienda", TIENDA);
    const id = await createOk(socks(store, { variants: [{ name: "XL", price: "4500" }] }));
    await saveVariantAction({ productId: id, variant: { name: "XXL", price: "5000" } });
    await saveVariantAction({ productId: id, variant: { name: "XS", price: "" } });
    expect((await history(id)).map((row) => row.summary)).toEqual(["Precio base", "XL", "XXL"]);
  });
});

describe("el tipo y las variantes", () => {
  it("el tipo no cambia al editar (la acción no lo acepta)", async () => {
    await as("admin");
    const store = await category("Tienda", TIENDA);
    const id = await createOk(socks(store));
    await updateProductAction({
      id,
      product: {
        name: "Medias",
        categoryId: store,
        businessUnitId: TIENDA,
        basePrice: "3500",
        type: "combo",
      } as never,
    });
    const [row] = await db.select().from(products).where(eq(products.id, id));
    expect(row.type).toBe("resale");
  });

  it("una variante tiene que ser del producto indicado", async () => {
    await as("admin");
    const store = await category("Tienda", TIENDA);
    const a = await createOk(socks(store));
    const b = await createOk(socks(store, { name: "Gaseosa", variants: [] }));
    const [s] = await variantsOf(a);
    for (const result of [
      await saveVariantAction({ productId: b, id: s.id, variant: { name: "S", price: "1" } }),
      await archiveVariantAction({ productId: b, id: s.id }),
      await setVariantActiveAction({ productId: b, id: s.id, active: false }),
      await reorderVariantsAction({ productId: b, ids: [s.id] }),
    ])
      expect(result).toMatchObject({ ok: false });
    expect((await variantsOf(a))[0]).toMatchObject({ name: "S", isActive: true, archivedAt: null });
  });

  it("apagar un talle, reordenar, no repetir nombres y hasta 20", async () => {
    await as("admin");
    const store = await category("Tienda", TIENDA);
    const id = await createOk(socks(store));
    const [s, m, l] = await variantsOf(id);
    expect(await setVariantActiveAction({ productId: id, id: m.id, active: false })).toMatchObject({
      ok: true,
    });
    expect(await reorderVariantsAction({ productId: id, ids: [l.id, m.id, s.id] })).toMatchObject({
      ok: true,
    });
    expect((await variantsOf(id)).map((v) => [v.name, v.isActive])).toEqual([
      ["L", true],
      ["M", false],
      ["S", true],
    ]);
    expect(
      await saveVariantAction({ productId: id, variant: { name: "s", price: "" } }),
    ).toMatchObject({ ok: false, code: "duplicate_variant" });

    for (let i = 4; i <= 20; i++)
      expect(
        await saveVariantAction({ productId: id, variant: { name: `T${i}`, price: "" } }),
      ).toMatchObject({ ok: true });
    expect(
      await saveVariantAction({ productId: id, variant: { name: "T21", price: "" } }),
    ).toMatchObject({ ok: false, code: "too_many_variants" });
    // Archivada, deja lugar.
    await archiveVariantAction({ productId: id, id: s.id });
    expect(
      await saveVariantAction({ productId: id, variant: { name: "T21", price: "" } }),
    ).toMatchObject({ ok: true });
  });
});

describe("tipos con su módulo", () => {
  it("con eventos apagado no se puede crear un paquete, ni siquiera por la acción", async () => {
    await as("admin");
    const events = await category("Eventos", EVENTOS);
    const packageInput = {
      type: "event_package",
      name: "Cumple Jump",
      categoryId: events,
      businessUnitId: EVENTOS,
      basePrice: "20000",
      variants: [
        { name: "Sala abierta", price: "" },
        { name: "Sala cerrada", price: "" },
      ],
    };
    expect(await create(packageInput)).toMatchObject({ ok: false, code: "type_not_available" });
    expect(await create({ ...packageInput, type: "timed_service" })).toMatchObject({
      ok: false,
      code: "type_not_available",
    });

    modules = ["events"];
    const id = await createOk(packageInput);
    // Apagado el módulo, el paquete no existe para el catálogo: no se edita ni se archiva.
    modules = [];
    expect(
      await updateProductAction({
        id,
        product: { name: "X", categoryId: events, businessUnitId: EVENTOS, basePrice: "1" },
      }),
    ).toMatchObject({ ok: false, code: "product_not_found" });
    expect(await archiveProductAction({ id })).toMatchObject({
      ok: false,
      code: "product_not_found",
    });
    expect(
      await saveVariantAction({ productId: id, variant: { name: "Otra", price: "" } }),
    ).toMatchObject({ ok: false, code: "product_not_found" });
  });
});

describe("archivar y restaurar", () => {
  it("archiva y restaura; no restaura si su categoría está archivada", async () => {
    await as("admin");
    const store = await category("Tienda", TIENDA);
    const id = await createOk(socks(store));
    expect(await archiveProductAction({ id })).toMatchObject({ ok: true });
    expect(await archiveProductAction({ id })).toMatchObject({ ok: false });
    expect(await restoreProductAction({ id })).toMatchObject({ ok: true });
    const [row] = await db.select().from(products).where(eq(products.id, id));
    expect(row.archivedAt).toBeNull();

    await archiveProductAction({ id });
    expect(await archiveCategoryAction({ id: store })).toMatchObject({ ok: true });
    expect(await restoreProductAction({ id })).toMatchObject({
      ok: false,
      code: "placement_archived",
    });
  });

  it("no se archiva una categoría ni una unidad que usa un producto no archivado", async () => {
    await as("admin");
    const store = await category("Tienda", SALTO);
    const id = await createOk(socks(store));
    const unit = await archiveBusinessUnitAction({ id: TIENDA });
    expect(unit).toMatchObject({ ok: false, code: "unit_in_use" });
    expect(unit.ok ? "" : unit.message).toBe(
      "La usan 1 producto. Pasalos a otra unidad antes de archivarla.",
    );
    expect(await archiveCategoryAction({ id: store })).toMatchObject({
      ok: false,
      code: "category_in_use",
    });
    await archiveProductAction({ id });
    expect(await archiveBusinessUnitAction({ id: TIENDA })).toMatchObject({ ok: true });
  });

  it("el orden de los productos se guarda dentro de su categoría", async () => {
    await as("admin");
    const store = await category("Tienda", TIENDA);
    const a = await createOk(socks(store, { name: "A", variants: [] }));
    const b = await createOk(socks(store, { name: "B", variants: [] }));
    const c = await createOk(socks(store, { name: "C", variants: [] }));
    expect(await reorderProductsAction({ categoryId: store, ids: [c, a, b] })).toMatchObject({
      ok: true,
    });
    const order = await db
      .select({ name: products.name })
      .from(products)
      .orderBy(asc(products.position));
    expect(order.map((row) => row.name)).toEqual(["C", "A", "B"]);
    expect(await reorderProductsAction({ categoryId: store, ids: [a, b] })).toMatchObject({
      ok: false,
      code: "stale_order",
    });
  });
});

describe("permisos", () => {
  it("sin catalog.manage no se ejecuta ninguna acción de productos", async () => {
    await as("admin");
    const store = await category("Tienda", TIENDA);
    const id = await createOk(socks(store));
    const [s] = await variantsOf(id);
    await as("manager");
    const results = [
      await create(socks(store, { name: "Otra" })),
      await updateProductAction({
        id,
        product: { name: "X", categoryId: store, businessUnitId: TIENDA, basePrice: "1" },
      }),
      await archiveProductAction({ id }),
      await restoreProductAction({ id }),
      await reorderProductsAction({ categoryId: store, ids: [id] }),
      await saveVariantAction({ productId: id, variant: { name: "XL", price: "" } }),
      await archiveVariantAction({ productId: id, id: s.id }),
      await setVariantActiveAction({ productId: id, id: s.id, active: false }),
      await reorderVariantsAction({ productId: id, ids: [s.id] }),
    ];
    for (const result of results) expect(result).toMatchObject({ ok: false, code: "unauthorized" });
    expect(await db.select().from(products)).toHaveLength(1);
  });
});

describe("lookup de productos", () => {
  it("devuelve identificador, nombre y tipo, sin precios ni archivados, y respeta los módulos", async () => {
    await as("admin");
    const store = await category("Tienda", TIENDA);
    const events = await category("Eventos", EVENTOS);
    const socksId = await createOk(socks(store, { sku: "MED-01" }));
    const old = await createOk(socks(store, { name: "Medias viejas", variants: [] }));
    await archiveProductAction({ id: old });
    modules = ["events"];
    await createOk({
      type: "event_package",
      name: "Cumple Jump",
      categoryId: events,
      businessUnitId: EVENTOS,
      basePrice: "20000",
    });

    const lookup = (q?: string) =>
      runLookup("products", {
        db,
        session,
        q,
        isModuleEnabled: async (key) => modules.includes(key),
      });
    const all = await lookup();
    expect(all).toEqual({
      status: "ok",
      items: [
        { id: expect.any(String), name: "Cumple Jump", code: "event_package" },
        { id: socksId, name: "Medias", code: "resale" },
      ],
    });
    expect(JSON.stringify(all)).not.toMatch(/3500|20000|price/i);
    expect(await lookup("MED-0")).toEqual({
      status: "ok",
      items: [{ id: socksId, name: "Medias", code: "resale" }],
    });

    modules = [];
    expect(await lookup()).toEqual({
      status: "ok",
      items: [{ id: socksId, name: "Medias", code: "resale" }],
    });
    // Sin sesión del personal, nada.
    expect(
      await runLookup("products", { db, session: null, isModuleEnabled: async () => true }),
    ).toEqual({ status: "unauthorized" });
  });
});

describe("caché de la web", () => {
  it("cada cambio de un producto vacía la caché del contenido público", async () => {
    await as("admin");
    const store = await category("Tienda", TIENDA);
    setContentCacheTtl(60_000);
    let loads = 0;
    const read = () => cachedContent("prueba", async () => ({ value: ++loads }));
    await read();
    await read();
    expect(loads).toBe(1);

    const id = await createOk(socks(store));
    await read();
    expect(loads).toBe(2);

    const [s] = await variantsOf(id);
    for (const change of [
      () =>
        updateProductAction({
          id,
          product: { name: "Medias", categoryId: store, businessUnitId: TIENDA, basePrice: "1" },
        }),
      () => saveVariantAction({ productId: id, id: s.id, variant: { name: "S", price: "2" } }),
      () => setVariantActiveAction({ productId: id, id: s.id, active: false }),
      () => archiveProductAction({ id }),
      () => restoreProductAction({ id }),
    ]) {
      const before = loads;
      expect(await change()).toMatchObject({ ok: true });
      await read();
      expect(loads).toBe(before + 1);
    }
  });
});
