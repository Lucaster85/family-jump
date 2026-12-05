import { and, asc, eq, like } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import { SEED_BUSINESS_UNITS } from "../../src/core/catalog";
import {
  auditLog,
  promotionProducts,
  promotions,
  roles,
  staffMembers,
  staffPermissionGrants,
} from "../../src/core/db/schema";
import { newId } from "../../src/core/ids";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import { cachedContent, setContentCacheTtl } from "../../src/core/web/content-cache";
import { saveCategoryAction } from "../../src/modules/catalog/actions/category-actions";
import {
  archiveProductAction,
  createProductAction,
} from "../../src/modules/catalog/actions/product-actions";
import {
  addCategoryToPromotionAction,
  archivePromotionAction,
  createPromotionAction,
  reorderPromotionsAction,
  setPromotionActiveAction,
  setPromotionProductsAction,
  updatePromotionAction,
} from "../../src/modules/catalog/actions/promotion-actions";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import { createTestDb, truncateAll } from "../helpers/db";

// Promociones (plan de la etapa 3, paso CA5).
const testDb = createTestDb();
const { db } = testDb;
let session: StaffSession | null = null;
let keys = 0;
const [SALTO] = SEED_BUSINESS_UNITS.map((unit) => unit.id);

async function as(roleKey: string, extras: string[] = []) {
  const id = newId();
  const [role] = await db.select({ id: roles.id }).from(roles).where(eq(roles.key, roleKey));
  await db
    .insert(staffMembers)
    .values({ id, firstName: roleKey, lastName: "Prueba", roleId: role.id });
  for (const permission of extras)
    await db
      .insert(staffPermissionGrants)
      .values({ id: newId(), staffMemberId: id, permission, reason: "prueba" });
  session = {
    staffMemberId: id,
    userId: newId(),
    isSuperadmin: false,
    method: "password",
    locationIds: [],
  };
  return id;
}

beforeEach(async () => {
  await truncateAll(testDb);
  await applyPermissionDefaults(db);
  setContentCacheTtl(0);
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
afterEach(() => setContentCacheTtl(0));
afterAll(async () => {
  setActionRuntime();
  await testDb.pool.end();
});

async function category(name: string, parentId: string | null = null) {
  const result = await saveCategoryAction({
    category: { name, parentId, defaultBusinessUnitId: null },
  });
  if (!result.ok) throw new Error(result.message);
  return result.data.id;
}

async function product(name: string, categoryId: string, price = "10000") {
  const result = await createProductAction(
    { product: { type: "resale", name, categoryId, businessUnitId: SALTO, basePrice: price } },
    { idempotencyKey: `p-${keys++}` },
  );
  if (!result.ok) throw new Error(result.message);
  return result.data.id;
}

/** El 2x1 de la aceptación: lunes a viernes de 10 a 15, a la venta todo diciembre. */
const twoForOne = (over: Record<string, unknown> = {}) => ({
  name: "2x1 de semana",
  type: "n_for_m" as const,
  buyQuantity: 2,
  payQuantity: 1,
  weekdays: "12345",
  timeFrom: "10:00",
  timeTo: "15:00",
  saleStartsAt: "2026-12-01T00:00",
  saleEndsAt: "2027-01-01T00:00",
  ...over,
});

async function create(productIds: string[], isActive = true, over: Record<string, unknown> = {}) {
  return createPromotionAction(
    { promotion: twoForOne(over) as never, productIds, isActive },
    { idempotencyKey: `promo-${keys++}` },
  );
}

async function setup() {
  await as("admin");
  const jumps = await category("Saltos");
  const oneHour = await product("1 hora", jumps, "10000");
  const twoHours = await product("2 horas", jumps, "18000");
  return { jumps, oneHour, twoHours };
}

const audits = async (action: string) =>
  db.select().from(auditLog).where(eq(auditLog.action, action));

describe("alta y estado", () => {
  it("carga el 2x1 de la aceptación con sus dos productos, en hora del negocio, y queda auditado", async () => {
    const { oneHour, twoHours } = await setup();
    const result = await create([oneHour, twoHours]);
    expect(result).toMatchObject({ ok: true });
    const [row] = await db.select().from(promotions);
    expect(row).toMatchObject({
      type: "n_for_m",
      buyQuantity: 2,
      payQuantity: 1,
      weekdays: "12345",
      timeFrom: "10:00:00",
      timeTo: "15:00:00",
      isActive: true,
      combinable: false,
      channelWeb: true,
      channelPos: true,
      position: 1,
    });
    // 00:00 de Buenos Aires son las 03:00 UTC.
    expect(row.saleStartsAt?.toISOString()).toBe("2026-12-01T03:00:00.000Z");
    expect((await db.select().from(promotionProducts)).map((p) => p.productId).sort()).toEqual(
      [oneHour, twoHours].sort(),
    );
    const [entry] = await audits("promotion.created");
    expect(entry).toMatchObject({ entityType: "promotion", entityId: row.id });
    expect(JSON.stringify(entry.after)).toContain(oneHour);
  });

  it("un 3x5 no se guarda; sin productos no se activa, pero se guarda en pausa", async () => {
    const { oneHour } = await setup();
    expect(await create([oneHour], true, { buyQuantity: 3, payQuantity: 5 })).toMatchObject({
      ok: false,
    });
    expect(await create([], true)).toMatchObject({ ok: false, code: "no_products" });
    const paused = await create([], false);
    expect(paused).toMatchObject({ ok: true });
    const id = paused.ok ? paused.data.id : "";
    expect(await setPromotionActiveAction({ id, active: true })).toMatchObject({
      ok: false,
      code: "no_products",
    });
    expect(await setPromotionProductsAction({ id, productIds: [oneHour] })).toMatchObject({
      ok: true,
    });
    expect(await setPromotionActiveAction({ id, active: true })).toMatchObject({ ok: true });
    // Activa, no se queda sin productos ni sin canales.
    expect(await setPromotionProductsAction({ id, productIds: [] })).toMatchObject({
      ok: false,
      code: "no_products",
    });
    expect(
      await updatePromotionAction({
        id,
        promotion: twoForOne({ channelWeb: false, channelPos: false }) as never,
      }),
    ).toMatchObject({ ok: false, code: "no_channel" });
  });

  it("pausar y activar quedan en la auditoría", async () => {
    const { oneHour } = await setup();
    const result = await create([oneHour]);
    const id = result.ok ? result.data.id : "";
    expect(await setPromotionActiveAction({ id, active: false })).toMatchObject({ ok: true });
    expect(await setPromotionActiveAction({ id, active: true })).toMatchObject({ ok: true });
    expect(await audits("promotion.paused")).toHaveLength(1);
    expect(await audits("promotion.activated")).toHaveLength(1);
  });

  it("es idempotente: el mismo formulario dos veces crea una sola", async () => {
    const { oneHour } = await setup();
    const options = { idempotencyKey: "misma" };
    const input = { promotion: twoForOne() as never, productIds: [oneHour], isActive: true };
    const first = await createPromotionAction(input, options);
    expect(await createPromotionAction(input, options)).toEqual(first);
    expect(await db.select().from(promotions)).toHaveLength(1);
  });

  it("solo las vencidas se archivan", async () => {
    const { oneHour } = await setup();
    const current = await create([oneHour], true, { saleStartsAt: "", saleEndsAt: "" });
    expect(await archivePromotionAction({ id: current.ok ? current.data.id : "" })).toMatchObject({
      ok: false,
      code: "not_expired",
    });
    const old = await create([oneHour], true, {
      saleStartsAt: "2020-01-01T00:00",
      saleEndsAt: "2020-02-01T00:00",
    });
    expect(await archivePromotionAction({ id: old.ok ? old.data.id : "" })).toMatchObject({
      ok: true,
    });
    expect(await audits("promotion.archived")).toHaveLength(1);
  });
});

describe("orden y productos", () => {
  it("reordena con la lista completa y lo audita", async () => {
    const { oneHour } = await setup();
    const a = await create([oneHour], true, { name: "A" });
    const b = await create([oneHour], true, { name: "B" });
    const ids = [a, b].map((r) => (r.ok ? r.data.id : ""));
    expect(await reorderPromotionsAction({ ids: [ids[1], ids[0]] })).toMatchObject({ ok: true });
    const order = await db
      .select({ name: promotions.name })
      .from(promotions)
      .orderBy(asc(promotions.position));
    expect(order.map((r) => r.name)).toEqual(["B", "A"]);
    expect(await reorderPromotionsAction({ ids: [ids[0]] })).toMatchObject({
      ok: false,
      code: "stale_order",
    });
    expect(await audits("promotion.reordered")).toHaveLength(1);
  });

  it("«Agregar todos los de una categoría» suma los de la categoría y sus subcategorías en ese momento", async () => {
    const { jumps, oneHour, twoHours } = await setup();
    const sub = await category("Promos de salto", jumps);
    const inSub = await product("Pase libre", sub);
    const old = await product("Vieja", jumps);
    await archiveProductAction({ id: old });
    const other = await category("Tienda");
    await product("Medias", other);

    const created = await create([], false);
    const id = created.ok ? created.data.id : "";
    const added = await addCategoryToPromotionAction({ id, categoryId: jumps });
    expect(added).toMatchObject({ ok: true, data: { added: 3 } });
    const ids = (
      await db.select().from(promotionProducts).where(eq(promotionProducts.promotionId, id))
    ).map((p) => p.productId);
    expect(ids.sort()).toEqual([oneHour, twoHours, inSub].sort());
    // Un producto nuevo de la categoría no entra solo.
    await product("Nuevo", jumps);
    expect(
      await db.select().from(promotionProducts).where(eq(promotionProducts.promotionId, id)),
    ).toHaveLength(3);
    // Volver a sumarla no repite.
    expect(await addCategoryToPromotionAction({ id, categoryId: jumps })).toMatchObject({
      data: { added: 1 },
    });
  });

  it("un producto archivado no se puede sumar", async () => {
    const { jumps } = await setup();
    const old = await product("Vieja", jumps);
    await archiveProductAction({ id: old });
    expect(await create([old], false)).toMatchObject({ ok: false, code: "product_not_found" });
  });
});

describe("permisos y caché", () => {
  it("con promotions.manage y sin catalog.manage se carga una promoción; sin el permiso, no", async () => {
    const { oneHour } = await setup();
    await as("reception", ["promotions.manage"]);
    expect(await create([oneHour])).toMatchObject({ ok: true });
    expect(
      await saveCategoryAction({
        category: { name: "X", parentId: null, defaultBusinessUnitId: null },
      }),
    ).toMatchObject({ ok: false, code: "unauthorized" });
    await as("manager");
    const [row] = await db.select().from(promotions);
    for (const result of [
      await create([oneHour]),
      await updatePromotionAction({ id: row.id, promotion: twoForOne() as never }),
      await setPromotionActiveAction({ id: row.id, active: false }),
      await reorderPromotionsAction({ ids: [row.id] }),
      await setPromotionProductsAction({ id: row.id, productIds: [] }),
      await archivePromotionAction({ id: row.id }),
    ])
      expect(result).toMatchObject({ ok: false, code: "unauthorized" });
  });

  it("cada cambio vacía la caché de la web", async () => {
    const { oneHour } = await setup();
    setContentCacheTtl(60_000);
    let loads = 0;
    const read = () => cachedContent("promos", async () => ({ value: ++loads }));
    await read();
    const created = await create([oneHour]);
    await read();
    expect(loads).toBe(2);
    await setPromotionActiveAction({ id: created.ok ? created.data.id : "", active: false });
    await read();
    expect(loads).toBe(3);
    expect(
      await db
        .select()
        .from(auditLog)
        .where(and(eq(auditLog.entityType, "promotion"), like(auditLog.action, "promotion.%"))),
    ).toHaveLength(2);
  });
});
