import { asc, eq } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import { listPriceRules, SEED_BUSINESS_UNITS } from "../../src/core/catalog";
import {
  holidays,
  locations,
  priceRules,
  productPriceHistory,
  productVariants,
  roles,
  staffMembers,
} from "../../src/core/db/schema";
import { newId } from "../../src/core/ids";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import { cachedContent, setContentCacheTtl } from "../../src/core/web/content-cache";
import { saveCategoryAction } from "../../src/modules/catalog/actions/category-actions";
import {
  archivePriceRuleAction,
  getWeekMapAction,
  reorderPriceRulesAction,
  savePriceRuleAction,
} from "../../src/modules/catalog/actions/price-rule-actions";
import { createProductAction } from "../../src/modules/catalog/actions/product-actions";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import { createTestDb, truncateAll } from "../helpers/db";

// Reglas de precio y mapa de la semana (plan de la etapa 3, paso CA4).
const testDb = createTestDb();
const { db } = testDb;
let session: StaffSession | null = null;
let keys = 0;
const [, TIENDA] = SEED_BUSINESS_UNITS.map((unit) => unit.id);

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

async function location(name: string, active = true) {
  const id = newId();
  await db.insert(locations).values({ id, name, isActive: active });
  return id;
}

/** "Cumple Jump" con sus dos modalidades, de $20.000. */
async function cumple() {
  await as("admin");
  const category = await saveCategoryAction({
    category: { name: `Eventos ${keys++}`, parentId: null, defaultBusinessUnitId: null },
  });
  if (!category.ok) throw new Error(category.message);
  const result = await createProductAction(
    {
      product: {
        type: "resale",
        name: "Cumple Jump",
        categoryId: category.data.id,
        businessUnitId: TIENDA,
        basePrice: "20000",
        variants: [
          { name: "Sala abierta", price: "" },
          { name: "Sala cerrada", price: "" },
        ],
      },
    },
    { idempotencyKey: `k-${keys++}` },
  );
  if (!result.ok) throw new Error(result.message);
  const variants = await db
    .select()
    .from(productVariants)
    .where(eq(productVariants.productId, result.data.id))
    .orderBy(asc(productVariants.position));
  return { id: result.data.id, abierta: variants[0].id, cerrada: variants[1].id };
}

const rule = (over: Record<string, unknown> = {}) => ({
  name: "Sábados y feriados",
  weekdays: "6",
  holidayMode: "include" as const,
  price: "28000",
  ...over,
});

async function save(productId: string, over: Record<string, unknown> = {}, id?: string) {
  const result = await savePriceRuleAction({ productId, id, rule: rule(over) as never });
  if (!result.ok) throw new Error(result.message);
  return result.data.id;
}

describe("reglas de precio", () => {
  it("cada alta, cambio y baja deja su fila en el historial con el resumen", async () => {
    const product = await cumple();
    const id = await save(product.id, { productVariantId: product.cerrada, price: "32000" });
    await save(
      product.id,
      { productVariantId: product.cerrada, price: "33000", timeFrom: "10:00", timeTo: "14:00" },
      id,
    );
    expect(await archivePriceRuleAction({ productId: product.id, id })).toMatchObject({ ok: true });

    const history = await db
      .select({
        change: productPriceHistory.change,
        price: productPriceHistory.price,
        summary: productPriceHistory.summary,
        priceRuleId: productPriceHistory.priceRuleId,
      })
      .from(productPriceHistory)
      .where(eq(productPriceHistory.productId, product.id))
      .orderBy(asc(productPriceHistory.createdAt), asc(productPriceHistory.id));
    expect(history.slice(1)).toEqual([
      {
        change: "rule_created",
        price: "32000.00",
        summary: "Sábados y feriados · Sala cerrada",
        priceRuleId: id,
      },
      {
        change: "rule_updated",
        price: "33000.00",
        summary: "Sábados y feriados · Sala cerrada · de 10 a 14",
        priceRuleId: id,
      },
      {
        change: "rule_archived",
        price: null,
        summary: "Sábados y feriados · Sala cerrada · de 10 a 14",
        priceRuleId: id,
      },
    ]);
    expect(await listPriceRules(db, product.id)).toEqual([]);
  });

  it("la modalidad tiene que ser del producto; la sede, activa; con más de una sede, el resumen la nombra", async () => {
    const product = await cumple();
    const other = await cumple();
    expect(
      await savePriceRuleAction({
        productId: product.id,
        rule: rule({ productVariantId: other.abierta }) as never,
      }),
    ).toMatchObject({ ok: false, code: "variant_not_found" });

    const closed = await location("Sede vieja", false);
    expect(
      await savePriceRuleAction({
        productId: product.id,
        rule: rule({ locationId: closed }) as never,
      }),
    ).toMatchObject({ ok: false, code: "location_not_found" });

    const centro = await location("Sede Centro");
    await location("Sede Norte");
    await save(product.id, { locationId: centro });
    await save(product.id, { name: "Viernes", weekdays: "5", holidayMode: "as_weekday" });
    expect((await listPriceRules(db, product.id)).map((r) => r.summary)).toEqual([
      "Sábados y feriados · Sede Centro",
      "Viernes · Todas las sedes",
    ]);
  });

  it("valida la ventana y el tope de 30 reglas por producto", async () => {
    const product = await cumple();
    for (const bad of [
      { weekdays: "", holidayMode: "as_weekday" },
      { timeFrom: "14:00", timeTo: "10:00" },
      { timeFrom: "10:00" },
      { dateFrom: "2027-01-31", dateTo: "2027-01-01" },
      { price: "-5" },
    ])
      expect(
        await savePriceRuleAction({ productId: product.id, rule: rule(bad) as never }),
      ).toMatchObject({ ok: false });
    for (let i = 0; i < 30; i++) await save(product.id, { name: `R${i}` });
    expect(
      await savePriceRuleAction({ productId: product.id, rule: rule({ name: "R30" }) as never }),
    ).toMatchObject({ ok: false, code: "too_many_rules" });
  });

  it("el orden se guarda con la lista completa y cambia el precio que se aplica", async () => {
    const product = await cumple();
    const cerrada = await save(product.id, { productVariantId: product.cerrada, price: "32000" });
    const general = await save(product.id, { price: "28000" });
    const week = async () => {
      const result = await getWeekMapAction({
        productId: product.id,
        date: "2026-12-12",
        variantId: product.cerrada,
        locationId: null,
      });
      if (!result.ok) throw new Error(result.message);
      return result.data;
    };
    expect((await week()).days[5].segments[0]).toMatchObject({
      price: "32000.00",
      ruleId: cerrada,
    });
    expect(
      await reorderPriceRulesAction({ productId: product.id, ids: [general, cerrada] }),
    ).toMatchObject({ ok: true });
    expect((await week()).days[5].segments[0]).toMatchObject({
      price: "28000.00",
      ruleId: general,
    });
    expect(await reorderPriceRulesAction({ productId: product.id, ids: [general] })).toMatchObject({
      ok: false,
      code: "stale_order",
    });
  });

  it("el mapa marca los feriados de la semana, va de 08:00 a 24:00 sin horarios y el domingo usa el base", async () => {
    const product = await cumple();
    await db
      .insert(holidays)
      .values({ id: newId(), date: "2026-12-07", name: "Feriado de prueba" });
    await save(product.id, { price: "28000" });
    const result = await getWeekMapAction({
      productId: product.id,
      date: "2026-12-09",
      variantId: product.abierta,
      locationId: null,
    });
    if (!result.ok) throw new Error(result.message);
    expect(result.data.weekStart).toBe("2026-12-07");
    expect(result.data.hours).toEqual({ start: 480, end: 1440 });
    expect(result.data.days[0]).toMatchObject({ holidayName: "Feriado de prueba" });
    expect(result.data.days[0].segments[0].price).toBe("28000.00");
    expect(result.data.days[6].segments).toEqual([
      { from: 480, to: 1440, price: "20000.00", source: "base", ruleId: null, ruleName: null },
    ]);
  });

  it("cada cambio de una regla vacía la caché de la web", async () => {
    const product = await cumple();
    setContentCacheTtl(60_000);
    let loads = 0;
    const read = () => cachedContent("reglas", async () => ({ value: ++loads }));
    await read();
    const id = await save(product.id);
    await read();
    expect(loads).toBe(2);
    await archivePriceRuleAction({ productId: product.id, id });
    await read();
    expect(loads).toBe(3);
  });
});

describe("permisos", () => {
  it("sin catalog.manage no se carga, ordena, archiva ni consulta el mapa", async () => {
    const product = await cumple();
    const id = await save(product.id);
    await as("manager");
    for (const result of [
      await savePriceRuleAction({ productId: product.id, rule: rule() as never }),
      await archivePriceRuleAction({ productId: product.id, id }),
      await reorderPriceRulesAction({ productId: product.id, ids: [id] }),
      await getWeekMapAction({
        productId: product.id,
        date: "2026-12-09",
        variantId: null,
        locationId: null,
      }),
    ])
      expect(result).toMatchObject({ ok: false, code: "unauthorized" });
    expect(await db.select().from(priceRules)).toHaveLength(1);
  });
});
