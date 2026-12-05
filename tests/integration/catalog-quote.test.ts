import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import { SEED_BUSINESS_UNITS } from "../../src/core/catalog";
import { holidays, locations, roles, staffMembers } from "../../src/core/db/schema";
import { newId } from "../../src/core/ids";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import { saveCategoryAction } from "../../src/modules/catalog/actions/category-actions";
import { savePriceRuleAction } from "../../src/modules/catalog/actions/price-rule-actions";
import { createProductAction } from "../../src/modules/catalog/actions/product-actions";
import { createPromotionAction } from "../../src/modules/catalog/actions/promotion-actions";
import {
  quotePreviewAction,
  quoteProductOptionsAction,
} from "../../src/modules/catalog/actions/quote-actions";
import { quoteCart } from "../../src/modules/catalog/pricing";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import { createTestDb, truncateAll } from "../helpers/db";

// Motor de cálculo y "Probar precios" (plan de la etapa 3, paso CA6).
const testDb = createTestDb();
const { db } = testDb;
let session: StaffSession | null = null;
let keys = 0;
const [SALTO] = SEED_BUSINESS_UNITS.map((unit) => unit.id);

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
  session = null;
  setActionRuntime({
    getDb: () => db,
    getStaffSession: async () => session,
    getCustomerSession: async () => null,
    getAuthContext: (s): AuthContext => ({
      session: s,
      getPermissions: (id) => getEffectivePermissions(db, id),
      isModuleEnabled: async () => false,
    }),
    getClientIp: async () => "127.0.0.1",
  });
});
afterAll(async () => {
  setActionRuntime();
  await testDb.pool.end();
});

async function product(
  name: string,
  categoryId: string,
  price: string,
  over: Record<string, unknown> = {},
) {
  const result = await createProductAction(
    {
      product: {
        type: "resale",
        name,
        categoryId,
        businessUnitId: SALTO,
        basePrice: price,
        ...over,
      } as never,
    },
    { idempotencyKey: `p-${keys++}` },
  );
  if (!result.ok) throw new Error(result.message);
  return result.data.id;
}

/** El 2x1 de la aceptación de CA5 en "1 hora" y "2 horas", y una sede. */
async function setup() {
  await as("admin");
  const sede = newId();
  await db.insert(locations).values({ id: sede, name: "Sede Centro" });
  const category = await saveCategoryAction({
    category: { name: "Saltos", parentId: null, defaultBusinessUnitId: null },
  });
  if (!category.ok) throw new Error(category.message);
  const oneHour = await product("1 hora", category.data.id, "10000");
  const twoHours = await product("2 horas", category.data.id, "18000");
  const localOnly = await product("Medias", category.data.id, "3500", { sellWeb: false });
  const promo = await createPromotionAction(
    {
      promotion: {
        name: "2x1 de semana",
        type: "n_for_m",
        buyQuantity: 2,
        payQuantity: 1,
        weekdays: "12345",
        timeFrom: "10:00",
        timeTo: "15:00",
        saleStartsAt: "2026-12-01T00:00",
        saleEndsAt: "2027-01-01T00:00",
      } as never,
      productIds: [oneHour, twoHours],
      isActive: true,
    },
    { idempotencyKey: `promo-${keys++}` },
  );
  if (!promo.ok) throw new Error(promo.message);
  return { sede, oneHour, twoHours, localOnly };
}

const preview = (over: Record<string, unknown> = {}, lines?: unknown[]) =>
  quotePreviewAction({
    lines: (lines ?? []) as never,
    visitAt: "2026-12-09T11:00",
    purchasedAt: "2026-12-05T10:00",
    locationId: null,
    channel: "pos",
    ...over,
  });

describe("quoteCart y quotePreview", () => {
  it("el ejemplo del 2x1 da lo mismo en el servidor que en las pruebas del motor", async () => {
    const { sede, oneHour, twoHours } = await setup();
    const lines = [
      { productId: twoHours, quantity: 2 },
      { productId: oneHour, quantity: 1 },
    ];
    const result = await preview({}, lines);
    expect(result).toMatchObject({
      ok: true,
      data: { discountTotal: "18000.00", total: "28000.00" },
    });
    // quoteCart directo, con la sede de la venta, da exactamente lo mismo.
    const useAt = new Date("2026-12-09T11:00:00-03:00");
    const direct = await quoteCart(db, {
      lines: lines.map((line) => ({ ...line, useAt })),
      locationId: sede,
      purchasedAt: new Date("2026-12-05T10:00:00-03:00"),
      channel: "pos",
    });
    expect(result.ok && result.data).toEqual(direct);
  });

  it("fuera de la ventana de uso o de la de venta, la promo no aplica", async () => {
    const { oneHour, twoHours } = await setup();
    const lines = [
      { productId: twoHours, quantity: 1 },
      { productId: oneHour, quantity: 1 },
    ];
    expect(await preview({ visitAt: "2026-12-09T17:00" }, lines)).toMatchObject({
      data: { discountTotal: "0.00" },
    });
    expect(await preview({ purchasedAt: "2027-01-02T10:00" }, lines)).toMatchObject({
      data: { discountTotal: "0.00" },
    });
    expect(await preview({}, lines)).toMatchObject({ data: { discountTotal: "10000.00" } });
  });

  it("las reglas de precio y los feriados se leen de la base", async () => {
    const { oneHour } = await setup();
    await db.insert(holidays).values({ id: newId(), date: "2026-12-08", name: "Feriado" });
    const rule = await savePriceRuleAction({
      productId: oneHour,
      rule: { name: "Feriados", weekdays: "", holidayMode: "include", price: "15000" } as never,
    });
    expect(rule).toMatchObject({ ok: true });
    const result = await preview({ visitAt: "2026-12-08T17:00" }, [
      { productId: oneHour, quantity: 1 },
    ]);
    expect(result).toMatchObject({
      data: {
        lines: [{ price: "15000.00", priceSource: "rule", ruleName: "Feriados" }],
        total: "15000.00",
      },
    });
  });

  it("un producto que no se vende por la web da el error claro con canal Web", async () => {
    const { localOnly } = await setup();
    expect(await preview({ channel: "web" }, [{ productId: localOnly, quantity: 1 }])).toEqual({
      ok: false,
      code: "not_sold_on_channel",
      message: "«Medias»: no se vende por la web.",
    });
  });

  it("con más de una sede activa hay que elegirla", async () => {
    const { oneHour } = await setup();
    await db.insert(locations).values({ id: newId(), name: "Sede Norte" });
    expect(await preview({}, [{ productId: oneHour, quantity: 1 }])).toMatchObject({
      ok: false,
      code: "location_required",
    });
  });

  it("rechaza un pedido con más grupos elegidos de los que puede tener un producto", async () => {
    const { oneHour } = await setup();
    const selections = Object.fromEntries(Array.from({ length: 13 }, () => [newId(), []]));
    // Lo frena la validación de la entrada, antes de leer nada (sin el tope, llegaba al cálculo).
    expect(await preview({}, [{ productId: oneHour, quantity: 1, selections }])).toMatchObject({
      ok: false,
      code: "invalid_input",
    });
  });

  it("las opciones de un producto para armar la línea", async () => {
    const { oneHour } = await setup();
    expect(await quoteProductOptionsAction({ productId: oneHour })).toEqual({
      ok: true,
      data: { type: "resale", variants: [], groups: [] },
    });
  });

  it("sin catalog.manage no se prueba nada", async () => {
    const { oneHour } = await setup();
    await as("manager");
    expect(await preview({}, [{ productId: oneHour, quantity: 1 }])).toMatchObject({
      ok: false,
      code: "unauthorized",
    });
    expect(await quoteProductOptionsAction({ productId: oneHour })).toMatchObject({
      ok: false,
      code: "unauthorized",
    });
  });
});
