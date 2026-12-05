import sharp from "sharp";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import { SEED_BUSINESS_UNITS } from "../../src/core/catalog";
import { roles, staffMembers } from "../../src/core/db/schema";
import { newId } from "../../src/core/ids";
import { FakeStorageProvider } from "../../src/core/providers/storage";
import { clearSettingsCache, setSetting } from "../../src/core/settings";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import { setStorage } from "../../src/core/storage";
import { createBlock, setContentCacheTtl, type Block } from "../../src/core/web";
import { saveCategoryAction } from "../../src/modules/catalog/actions/category-actions";
import { savePriceRuleAction } from "../../src/modules/catalog/actions/price-rule-actions";
import {
  archiveProductAction,
  createProductAction,
  updateProductAction,
} from "../../src/modules/catalog/actions/product-actions";
import { createPromotionAction } from "../../src/modules/catalog/actions/promotion-actions";
import { deleteMediaAction, uploadMediaAction } from "../../src/modules/web/actions/media-actions";
import { createPageAction, publishPageAction } from "../../src/modules/web/actions/page-actions";
import { getPublishedPage } from "../../src/modules/web/pages";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import { createTestDb, truncateAll } from "../helpers/db";

// Bloques "Precios y packs" y "Promociones" en la web (plan de la etapa 3, paso CA7).
const testDb = createTestDb();
const { db } = testDb;
let session: StaffSession | null = null;
let keys = 0;
const [, , EVENTOS] = SEED_BUSINESS_UNITS.map((unit) => unit.id);

async function asAdmin() {
  const id = newId();
  const [role] = await db.select({ id: roles.id }).from(roles).where(eq(roles.key, "admin"));
  await db
    .insert(staffMembers)
    .values({ id, firstName: "admin", lastName: "Prueba", roleId: role.id });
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
  await setSetting("platform.modules", ["cms"], "test", db);
  clearSettingsCache();
  setStorage(new FakeStorageProvider());
  setContentCacheTtl(0);
  session = null;
  setActionRuntime({
    getDb: () => db,
    getStaffSession: async () => session,
    getCustomerSession: async () => null,
    getAuthContext: (s): AuthContext => ({
      session: s,
      getPermissions: (id) => getEffectivePermissions(db, id),
      isModuleEnabled: async (key) => key === "cms",
    }),
    getClientIp: async () => "127.0.0.1",
  });
});
afterEach(() => setContentCacheTtl(0));
afterAll(async () => {
  setActionRuntime();
  setStorage();
  await testDb.pool.end();
});

/** "Cumple Jump" de $20.000 con las reglas del ejemplo de 4.2 (sin modalidades). */
async function cumple() {
  await asAdmin();
  const category = await saveCategoryAction({
    category: { name: "Eventos", parentId: null, defaultBusinessUnitId: null },
  });
  if (!category.ok) throw new Error(category.message);
  const created = await createProductAction(
    {
      product: {
        type: "resale",
        name: "Cumple Jump",
        shortDescription: "Dos horas de salto",
        sku: "CUMPLE-01",
        categoryId: category.data.id,
        businessUnitId: EVENTOS,
        basePrice: "20000",
        sellWeb: true,
      },
    },
    { idempotencyKey: `k-${keys++}` },
  );
  if (!created.ok) throw new Error(created.message);
  const id = created.data.id;
  for (const rule of [
    { name: "Sábados y feriados", weekdays: "6", holidayMode: "include", price: "28000" },
    { name: "Viernes", weekdays: "5", price: "25000" },
    { name: "Lunes a jueves", weekdays: "1234", holidayMode: "exclude", price: "22000" },
  ]) {
    const saved = await savePriceRuleAction({ productId: id, rule: rule as never });
    if (!saved.ok) throw new Error(saved.message);
  }
  return { id, categoryId: category.data.id };
}

async function publish(blocks: Block[]) {
  const created = await createPageAction({ title: "Precios", slug: "precios" });
  if (!created.ok) throw new Error(created.message);
  const published = await publishPageAction({ id: created.data.id, blocks });
  if (!published.ok) throw new Error(published.message);
  return created.data.id;
}

const productsBlock = (productIds: string[], priceDisplay = "from"): Block => ({
  ...createBlock("products"),
  data: {
    heading: "Precios",
    productIds,
    priceDisplay,
    locationId: null,
    buttonText: "",
    buttonTarget: "",
  },
});
const promotionsBlock = (): Block => ({
  ...createBlock("promotions"),
  data: { heading: "Promos", intro: "", locationId: null, buttonText: "", buttonTarget: "" },
});

describe("bloques del catálogo en la web", () => {
  it("«Precios y packs» muestra «Desde» y, en detalle, las reglas; solo datos públicos", async () => {
    const product = await cumple();
    const from = productsBlock([product.id]);
    const detail = productsBlock([product.id], "detail");
    await publish([from, detail]);
    const page = await getPublishedPage("precios", db);
    expect(page?.context.catalog?.[from.id]).toEqual({
      kind: "products",
      cards: [
        {
          name: "Cumple Jump",
          shortDescription: "Dos horas de salto",
          image: null,
          priceText: "Desde $ 20.000",
          detail: null,
          otherText: null,
        },
      ],
    });
    const detailView = page?.context.catalog?.[detail.id];
    expect(detailView).toMatchObject({
      cards: [
        {
          detail: [
            {
              modality: null,
              rows: [
                { label: "Sábados y feriados", price: "$ 28.000" },
                { label: "Viernes", price: "$ 25.000" },
                { label: "Lunes a jueves", price: "$ 22.000" },
              ],
            },
          ],
          otherText: "Otros días y horarios: $ 20.000",
        },
      ],
    });
    // Lo que recibe PageBlocks no tiene nada interno.
    const shown = JSON.stringify(page?.context.catalog);
    for (const internal of [
      "CUMPLE-01",
      "vat",
      "21",
      "sellWeb",
      "sell",
      "position",
      product.id,
      "ruleId",
    ])
      expect(shown, internal).not.toContain(internal);
  });

  it("cambiar un precio se ve al instante; un producto archivado desaparece del bloque", async () => {
    const product = await cumple();
    const block = productsBlock([product.id]);
    await publish([block]);
    setContentCacheTtl(60_000);
    const priceText = async () =>
      (await getPublishedPage("precios", db))?.context.catalog?.[block.id];
    expect(await priceText()).toMatchObject({ cards: [{ priceText: "Desde $ 20.000" }] });
    expect(
      await updateProductAction({
        id: product.id,
        product: {
          name: "Cumple Jump",
          categoryId: product.categoryId,
          businessUnitId: EVENTOS,
          basePrice: "30000",
        },
      }),
    ).toMatchObject({ ok: true });
    expect(await priceText()).toMatchObject({ cards: [{ priceText: "Desde $ 22.000" }] });
    await archiveProductAction({ id: product.id });
    expect(await priceText()).toEqual({ kind: "products", cards: [] });
  });

  it("«Promociones» muestra solo las activas marcadas para la web; una programada todavía no", async () => {
    const product = await cumple();
    const promo = (name: string, over: Record<string, unknown>) =>
      createPromotionAction(
        {
          promotion: {
            name,
            type: "percent",
            percent: "10",
            weekdays: "12345",
            timeFrom: "10:00",
            timeTo: "15:00",
            showOnWeb: true,
            publicDescription: "Para los días de semana",
            ...over,
          } as never,
          productIds: [product.id],
          isActive: true,
        },
        { idempotencyKey: `p-${keys++}` },
      );
    expect(await promo("Activa", {})).toMatchObject({ ok: true });
    expect(await promo("Programada", { saleStartsAt: "2099-01-01T00:00" })).toMatchObject({
      ok: true,
    });
    expect(await promo("Oculta", { showOnWeb: false })).toMatchObject({ ok: true });
    const block = promotionsBlock();
    await publish([block]);
    expect((await getPublishedPage("precios", db))?.context.catalog?.[block.id]).toEqual({
      kind: "promotions",
      cards: [
        {
          label: "10 % menos",
          name: "Activa",
          description: "Para los días de semana",
          image: null,
          windowText: "Lunes a viernes · de 10 a 15",
        },
      ],
    });
  });

  it("una foto que usa un producto no se borra de la biblioteca", async () => {
    const product = await cumple();
    const uploaded = await uploadMediaAction({
      file: new File(
        [
          await sharp({ create: { width: 800, height: 600, channels: 3, background: "#369" } })
            .jpeg()
            .toBuffer(),
        ],
        "f.jpg",
        { type: "image/jpeg" },
      ),
    });
    if (!uploaded.ok) throw new Error(uploaded.message);
    expect(
      await updateProductAction({
        id: product.id,
        product: {
          name: "Cumple Jump",
          categoryId: product.categoryId,
          businessUnitId: EVENTOS,
          basePrice: "20000",
          imageMediaId: uploaded.data.id,
        },
      }),
    ).toMatchObject({ ok: true });
    const result = await deleteMediaAction({ id: uploaded.data.id });
    expect(result).toMatchObject({ ok: false, code: "in_use" });
    expect(result.ok ? "" : result.message).toContain("el producto «Cumple Jump»");
  });
});
