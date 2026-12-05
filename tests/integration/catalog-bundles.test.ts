import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import { describeBundle, listBundleGroups, SEED_BUSINESS_UNITS } from "../../src/core/catalog";
import { bundleGroupOptions, productVariants, roles, staffMembers } from "../../src/core/db/schema";
import { newId } from "../../src/core/ids";
import { resolveBundleSelection } from "../../src/core/pricing/bundles";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import { setContentCacheTtl } from "../../src/core/web/content-cache";
import {
  archiveBundleGroupAction,
  archiveBundleOptionAction,
  reorderBundleGroupsAction,
  reorderBundleOptionsAction,
  saveBundleGroupAction,
  saveBundleOptionAction,
} from "../../src/modules/catalog/actions/bundle-actions";
import { saveCategoryAction } from "../../src/modules/catalog/actions/category-actions";
import {
  archiveProductAction,
  createProductAction,
} from "../../src/modules/catalog/actions/product-actions";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import { createTestDb, truncateAll } from "../helpers/db";

// Combos y paquetes (plan de la etapa 3, paso CA3).
const testDb = createTestDb();
const { db } = testDb;
let session: StaffSession | null = null;
let modules: string[] = ["bookings", "events"];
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
  modules = ["bookings", "events"];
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
afterAll(async () => {
  setActionRuntime();
  await testDb.pool.end();
});

let categoryId = "";
async function product(
  name: string,
  type: string,
  over: Record<string, unknown> = {},
): Promise<string> {
  if (!categoryId) throw new Error("falta la categoría");
  const result = await createProductAction(
    {
      product: {
        type,
        name,
        categoryId,
        businessUnitId: type === "event_package" ? EVENTOS : type === "resale" ? TIENDA : SALTO,
        basePrice: "1000",
        ...over,
      } as never,
    },
    { idempotencyKey: `k-${Date.now()}-${keys++}` },
  );
  if (!result.ok) throw new Error(result.message);
  return result.data.id;
}

const included = (productId: string, quantityBasis = "per_unit", over = {}) => ({
  productId,
  quantity: "1",
  quantityBasis: quantityBasis as "per_unit",
  isDefault: true,
  ...over,
});

async function group(
  bundleId: string,
  name: string,
  firstOption: ReturnType<typeof included>,
  min = 1,
  max = 1,
) {
  const result = await saveBundleGroupAction({
    productId: bundleId,
    group: { name, minChoices: min, maxChoices: max },
    firstOption,
  });
  if (!result.ok) throw new Error(result.message);
  return result.data.id;
}

async function setup() {
  await as("admin");
  const result = await saveCategoryAction({
    category: { name: `Varios ${keys++}`, parentId: null, defaultBusinessUnitId: null },
  });
  if (!result.ok) throw new Error(result.message);
  categoryId = result.data.id;
}

describe("combo", () => {
  it("arma «Salto + medias»: el salto incluido y las medias incluidas con el talle a elegir al entregar", async () => {
    await setup();
    const jump = await product("Salto 1 hora", "timed_service");
    const socks = await product("Medias", "resale", {
      variants: [
        { name: "S", price: "" },
        { name: "M", price: "" },
      ],
    });
    const combo = await product("Salto + medias", "combo");
    await group(combo, "Salto", included(jump));
    await group(combo, "Medias", included(socks));

    const groups = await listBundleGroups(db, combo);
    expect(groups.map((g) => [g.name, g.minChoices, g.maxChoices, g.options.length])).toEqual([
      ["Salto", 1, 1, 1],
      ["Medias", 1, 1, 1],
    ]);
    expect(groups[1].options[0]).toMatchObject({
      productName: "Medias",
      productVariantId: null,
      quantityBasis: "per_unit",
      quantity: "1.000",
      surcharge: "0.00",
    });
    expect(describeBundle(groups, "combo")).toBe("Incluye 1 Salto 1 hora · Incluye 1 Medias");
    // Dos combos: dos saltos y dos pares.
    expect(resolveBundleSelection({ groups, units: 2 }).components).toEqual([
      { productId: jump, productVariantId: null, quantity: "2.000" },
      { productId: socks, productVariantId: null, quantity: "2.000" },
    ]);
  });

  it("en un combo la cantidad es siempre por unidad, aunque se mande otra cosa", async () => {
    await setup();
    const soda = await product("Gaseosa", "resale");
    const combo = await product("Merienda", "combo");
    const groupId = await group(combo, "Bebida", included(soda, "per_event"));
    const [option] = await db
      .select()
      .from(bundleGroupOptions)
      .where(eq(bundleGroupOptions.bundleGroupId, groupId));
    expect(option.quantityBasis).toBe("per_unit");
  });

  it("qué puede ir adentro: un combo no lleva otro combo, ni un paquete, ni a sí mismo, ni algo archivado", async () => {
    await setup();
    const soda = await product("Gaseosa", "resale");
    const other = await product("Otro combo", "combo");
    const pkg = await product("Cumple", "event_package");
    const old = await product("Vieja", "resale");
    await archiveProductAction({ id: old });
    const combo = await product("Merienda", "combo");
    const save = (productId: string) =>
      saveBundleGroupAction({
        productId: combo,
        group: { name: "X", minChoices: 1, maxChoices: 1 },
        firstOption: included(productId),
      });
    expect(await save(other)).toMatchObject({ ok: false, code: "option_type_not_allowed" });
    expect(await save(pkg)).toMatchObject({ ok: false, code: "option_type_not_allowed" });
    expect(await save(combo)).toMatchObject({ ok: false, code: "option_is_bundle" });
    expect(await save(old)).toMatchObject({ ok: false, code: "option_product_not_found" });
    expect(await save(soda)).toMatchObject({ ok: true });
    // Un producto de reventa no se arma con grupos.
    expect(
      await saveBundleGroupAction({
        productId: soda,
        group: { name: "X", minChoices: 1, maxChoices: 1 },
        firstOption: included(combo),
      }),
    ).toMatchObject({ ok: false, code: "not_a_bundle" });
    // Con reservas apagado, un salto no puede ser opción.
    const jump = await product("Salto", "timed_service");
    modules = ["events"];
    expect(await save(jump)).toMatchObject({ ok: false, code: "option_type_not_allowed" });
  });

  it("la variante fija tiene que ser del producto de la opción", async () => {
    await setup();
    const socks = await product("Medias", "resale", { variants: [{ name: "S", price: "" }] });
    const shirt = await product("Remera", "resale", { variants: [{ name: "S", price: "" }] });
    const combo = await product("Combo", "combo");
    const [shirtVariant] = await db
      .select()
      .from(productVariants)
      .where(eq(productVariants.productId, shirt));
    expect(
      await saveBundleGroupAction({
        productId: combo,
        group: { name: "Medias", minChoices: 1, maxChoices: 1 },
        firstOption: included(socks, "per_unit", { productVariantId: shirtVariant.id }),
      }),
    ).toMatchObject({ ok: false, code: "variant_not_found" });
  });
});

describe("paquete", () => {
  it("arma el paquete del ejemplo de 4.4 y resolveBundleSelection da sus cantidades y recargos", async () => {
    await setup();
    const pizza = await product("Pizza", "resale");
    const burger = await product("Hamburguesa", "resale");
    const host = await product("Animador", "resale");
    const extension = await product("Extensión de 30 minutos", "resale");
    const pkg = await product("Cumple Jump", "event_package", { basePrice: "20000" });

    const food = await group(pkg, "Comida", included(pizza, "per_person"));
    expect(
      await saveBundleOptionAction({
        productId: pkg,
        groupId: food,
        option: { ...included(burger, "per_person"), isDefault: false, surcharge: "1500" },
      }),
    ).toMatchObject({ ok: true });
    await group(pkg, "Animación", included(host, "per_event"));
    await group(
      pkg,
      "Extras",
      included(extension, "per_event", { isDefault: false, surcharge: "40000" }),
      0,
      1,
    );

    const groups = await listBundleGroups(db, pkg);
    expect(describeBundle(groups, "event_package")).toBe(
      "Elegí 1 comida entre 2 · Incluye 1 Animador por evento · Hasta 1 extras",
    );
    const burgerOption = groups[0].options.find((o) => o.productId === burger)!;
    const extensionOption = groups[2].options[0];
    const result = resolveBundleSelection({
      groups,
      selections: { [groups[0].id]: [burgerOption.id], [groups[2].id]: [extensionOption.id] },
      persons: 15,
    });
    expect(result.unitSurcharge).toBe("1500.00");
    expect(result.eventSurcharge).toBe("40000.00");
    expect(result.components).toEqual([
      { productId: burger, productVariantId: null, quantity: "15.000" },
      { productId: host, productVariantId: null, quantity: "1.000" },
      { productId: extension, productVariantId: null, quantity: "1.000" },
    ]);
  });

  it("en un paquete cada cosa va por persona o por evento; un combo sí puede ir adentro", async () => {
    await setup();
    const soda = await product("Gaseosa", "resale");
    const combo = await product("Merienda", "combo");
    const pkg = await product("Cumple", "event_package");
    expect(
      await saveBundleGroupAction({
        productId: pkg,
        group: { name: "Bebida", minChoices: 1, maxChoices: 1 },
        firstOption: included(soda, "per_unit"),
      }),
    ).toMatchObject({ ok: false, code: "invalid_basis" });
    expect(
      await saveBundleGroupAction({
        productId: pkg,
        group: { name: "Merienda", minChoices: 1, maxChoices: 1 },
        firstOption: included(combo, "per_person"),
      }),
    ).toMatchObject({ ok: true });
  });
});

describe("reglas del grupo", () => {
  it("un grupo con mínimo mayor que sus opciones no se guarda; se crea con su primera opción", async () => {
    await setup();
    const soda = await product("Gaseosa", "resale");
    const water = await product("Agua", "resale");
    const combo = await product("Merienda", "combo");
    expect(
      await saveBundleGroupAction({
        productId: combo,
        group: { name: "Bebida", minChoices: 2, maxChoices: 2 },
        firstOption: included(soda),
      }),
    ).toMatchObject({ ok: false, code: "not_enough_options" });
    expect(
      await saveBundleGroupAction({
        productId: combo,
        group: { name: "Bebida", minChoices: 1, maxChoices: 1 },
      }),
    ).toMatchObject({ ok: false, code: "missing_option" });

    const drinks = await group(combo, "Bebida", included(soda));
    await saveBundleOptionAction({
      productId: combo,
      groupId: drinks,
      option: { ...included(water), isDefault: false },
    });
    // Con dos opciones, ya se puede pedir elegir 2.
    expect(
      await saveBundleGroupAction({
        productId: combo,
        id: drinks,
        group: { name: "Bebidas", minChoices: 2, maxChoices: 2 },
      }),
    ).toMatchObject({ ok: true });
    // Sacar una dejaría un máximo imposible; la última no se saca.
    const options = (await listBundleGroups(db, combo))[0].options;
    expect(
      await archiveBundleOptionAction({ productId: combo, groupId: drinks, id: options[1].id }),
    ).toMatchObject({ ok: false, code: "not_enough_options" });
    await saveBundleGroupAction({
      productId: combo,
      id: drinks,
      group: { name: "Bebida", minChoices: 1, maxChoices: 1 },
    });
    expect(
      await archiveBundleOptionAction({ productId: combo, groupId: drinks, id: options[1].id }),
    ).toMatchObject({ ok: true });
    expect(
      await archiveBundleOptionAction({ productId: combo, groupId: drinks, id: options[0].id }),
    ).toMatchObject({ ok: false, code: "last_option" });
  });

  it("las opciones por defecto no pasan del máximo", async () => {
    await setup();
    const soda = await product("Gaseosa", "resale");
    const water = await product("Agua", "resale");
    const combo = await product("Merienda", "combo");
    const drinks = await group(combo, "Bebida", included(soda));
    expect(
      await saveBundleOptionAction({
        productId: combo,
        groupId: drinks,
        option: included(water),
      }),
    ).toMatchObject({ ok: false, code: "too_many_defaults" });
  });

  it("el grupo y la opción tienen que ser del producto indicado; ordenar y archivar", async () => {
    await setup();
    const soda = await product("Gaseosa", "resale");
    const water = await product("Agua", "resale");
    const a = await product("Combo A", "combo");
    const b = await product("Combo B", "combo");
    const groupA1 = await group(a, "Bebida", included(soda));
    const groupA2 = await group(a, "Otra", included(water));
    const groupB = await group(b, "Bebida", included(soda));
    const [optionA] = (await listBundleGroups(db, a))[0].options;

    for (const result of [
      await saveBundleGroupAction({
        productId: b,
        id: groupA1,
        group: { name: "X", minChoices: 1, maxChoices: 1 },
      }),
      await archiveBundleGroupAction({ productId: b, id: groupA1 }),
      await saveBundleOptionAction({ productId: b, groupId: groupA1, option: included(water) }),
      await saveBundleOptionAction({
        productId: a,
        groupId: groupA2,
        id: optionA.id,
        option: { ...included(water), isDefault: false },
      }),
      await archiveBundleOptionAction({ productId: b, groupId: groupB, id: optionA.id }),
      await reorderBundleOptionsAction({ productId: b, groupId: groupA1, ids: [optionA.id] }),
    ])
      expect(result).toMatchObject({ ok: false });

    expect(
      await reorderBundleGroupsAction({ productId: a, ids: [groupA2, groupA1] }),
    ).toMatchObject({ ok: true });
    expect((await listBundleGroups(db, a)).map((g) => g.name)).toEqual(["Otra", "Bebida"]);
    expect(await archiveBundleGroupAction({ productId: a, id: groupA2 })).toMatchObject({
      ok: true,
    });
    expect((await listBundleGroups(db, a)).map((g) => g.name)).toEqual(["Bebida"]);
  });

  it("archivar un producto que es opción: se archiva igual y el combo lo marca como que ya no se vende", async () => {
    await setup();
    const soda = await product("Gaseosa", "resale");
    const combo = await product("Merienda", "combo");
    await group(combo, "Bebida", included(soda));
    expect(await archiveProductAction({ id: soda })).toMatchObject({ ok: true });
    expect((await listBundleGroups(db, combo))[0].options[0].productArchived).toBe(true);
  });
});

describe("permisos", () => {
  it("sin catalog.manage no se arma nada", async () => {
    await setup();
    const soda = await product("Gaseosa", "resale");
    const combo = await product("Merienda", "combo");
    const drinks = await group(combo, "Bebida", included(soda));
    await as("reception");
    for (const result of [
      await saveBundleGroupAction({
        productId: combo,
        group: { name: "X", minChoices: 1, maxChoices: 1 },
        firstOption: included(soda),
      }),
      await archiveBundleGroupAction({ productId: combo, id: drinks }),
      await reorderBundleGroupsAction({ productId: combo, ids: [drinks] }),
      await saveBundleOptionAction({ productId: combo, groupId: drinks, option: included(soda) }),
    ])
      expect(result).toMatchObject({ ok: false, code: "unauthorized" });
  });
});
