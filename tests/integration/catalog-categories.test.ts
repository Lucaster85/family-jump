import { asc, eq, isNull } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import { SEED_BUSINESS_UNITS } from "../../src/core/catalog";
import { businessUnits, productCategories, roles, staffMembers } from "../../src/core/db/schema";
import { newId } from "../../src/core/ids";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import {
  archiveBusinessUnitAction,
  archiveCategoryAction,
  reorderBusinessUnitsAction,
  reorderCategoriesAction,
  saveBusinessUnitAction,
  saveCategoryAction,
} from "../../src/modules/catalog/actions/category-actions";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import { createTestDb, truncateAll } from "../helpers/db";

// Unidades de negocio y categorías (plan de la etapa 3, paso CA1).
const testDb = createTestDb();
const { db } = testDb;
let session: StaffSession | null = null;

const [SALTO, TIENDA, EVENTOS, GASTRONOMIA] = SEED_BUSINESS_UNITS.map((unit) => unit.id);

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
  return id;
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

async function category(name: string, parentId: string | null = null, unit: string | null = null) {
  const result = await saveCategoryAction({
    category: { name, parentId, defaultBusinessUnitId: unit },
  });
  if (!result.ok) throw new Error(result.message);
  return result.data.id;
}

const activeUnits = async () =>
  (
    await db
      .select({ id: businessUnits.id, name: businessUnits.name })
      .from(businessUnits)
      .where(isNull(businessUnits.archivedAt))
      .orderBy(asc(businessUnits.position))
  ).map((unit) => unit.name);

const childrenOf = async (parentId: string) =>
  (
    await db
      .select({ name: productCategories.name })
      .from(productCategories)
      .where(eq(productCategories.parentId, parentId))
      .orderBy(asc(productCategories.position))
  ).map((row) => row.name);

describe("unidades de negocio", () => {
  it("la migración carga Salto, Tienda, Eventos y Gastronomía, en ese orden", async () => {
    expect(await activeUnits()).toEqual(["Salto", "Tienda", "Eventos", "Gastronomía"]);
  });

  it("se agrega una al final, se renombra y no se repite el nombre (sin importar acentos)", async () => {
    await as("admin");
    const created = await saveBusinessUnitAction({ unit: { name: "Vouchers" } });
    expect(created).toMatchObject({ ok: true });
    expect(await activeUnits()).toEqual(["Salto", "Tienda", "Eventos", "Gastronomía", "Vouchers"]);

    expect(await saveBusinessUnitAction({ unit: { name: "gastronomia" } })).toMatchObject({
      ok: false,
      code: "duplicate_name",
    });
    expect(
      await saveBusinessUnitAction({ id: TIENDA, unit: { name: "Tienda de la entrada" } }),
    ).toMatchObject({ ok: true });
    // Renombrar con el mismo nombre (otra forma de escribirlo) no choca consigo misma.
    expect(await saveBusinessUnitAction({ id: SALTO, unit: { name: "SALTO" } })).toMatchObject({
      ok: true,
    });
    expect(await activeUnits()).toContain("Tienda de la entrada");
  });

  it("el orden se guarda con la lista completa; una lista vieja o incompleta no se guarda", async () => {
    await as("admin");
    expect(
      await reorderBusinessUnitsAction({ ids: [GASTRONOMIA, SALTO, TIENDA, EVENTOS] }),
    ).toMatchObject({ ok: true });
    expect(await activeUnits()).toEqual(["Gastronomía", "Salto", "Tienda", "Eventos"]);

    expect(await reorderBusinessUnitsAction({ ids: [SALTO, TIENDA, EVENTOS] })).toMatchObject({
      ok: false,
      code: "stale_order",
    });
    expect(await activeUnits()).toEqual(["Gastronomía", "Salto", "Tienda", "Eventos"]);
  });

  it("no se archiva una unidad que usa una categoría; libre, sí; y siempre queda al menos una", async () => {
    await as("admin");
    const store = await category("Tienda", null, TIENDA);
    const result = await archiveBusinessUnitAction({ id: TIENDA });
    expect(result).toMatchObject({ ok: false, code: "unit_in_use" });
    expect(result.ok ? "" : result.message).toBe(
      "La usan 1 categoría. Pasalas a otra unidad antes de archivarla.",
    );

    // Con la categoría pasada a otra unidad, ya se puede.
    expect(
      await saveCategoryAction({
        id: store,
        category: { name: "Tienda", parentId: null, defaultBusinessUnitId: SALTO },
      }),
    ).toMatchObject({ ok: true });
    expect(await archiveBusinessUnitAction({ id: TIENDA })).toMatchObject({ ok: true });
    expect(await activeUnits()).toEqual(["Salto", "Eventos", "Gastronomía"]);

    // Una categoría archivada no cuenta como uso.
    await archiveCategoryAction({ id: store });
    expect(await archiveBusinessUnitAction({ id: SALTO })).toMatchObject({ ok: true });
    expect(await archiveBusinessUnitAction({ id: EVENTOS })).toMatchObject({ ok: true });
    expect(await archiveBusinessUnitAction({ id: GASTRONOMIA })).toMatchObject({
      ok: false,
      code: "last_unit",
    });
    // Archivada, no se elige en una categoría.
    expect(
      await saveCategoryAction({
        category: { name: "Otra", parentId: null, defaultBusinessUnitId: TIENDA },
      }),
    ).toMatchObject({ ok: false, code: "unit_not_found" });
  });
});

describe("categorías", () => {
  it("carga «Salto > Entradas» y «Tienda > Medias» con su unidad por defecto", async () => {
    await as("admin");
    const jump = await category("Salto", null, SALTO);
    const store = await category("Tienda", null, TIENDA);
    await category("Entradas", jump, SALTO);
    await category("Medias", store, TIENDA);
    expect(await childrenOf(jump)).toEqual(["Entradas"]);
    expect(await childrenOf(store)).toEqual(["Medias"]);
    const [medias] = await db
      .select()
      .from(productCategories)
      .where(eq(productCategories.name, "Medias"));
    expect(medias).toMatchObject({ parentId: store, defaultBusinessUnitId: TIENDA });
    // Quien la cargó queda en las columnas de auditoría.
    expect(medias.createdBy).toBe(session?.staffMemberId);
  });

  it("no se puede crear una subcategoría de una subcategoría ni pasar a otra una que tiene hijas", async () => {
    await as("admin");
    const jump = await category("Salto");
    const tickets = await category("Entradas", jump);
    expect(
      await saveCategoryAction({
        category: { name: "Promos", parentId: tickets, defaultBusinessUnitId: null },
      }),
    ).toMatchObject({ ok: false, code: "too_deep" });

    const store = await category("Tienda");
    expect(
      await saveCategoryAction({
        id: jump,
        category: { name: "Salto", parentId: store, defaultBusinessUnitId: null },
      }),
    ).toMatchObject({ ok: false, code: "has_children" });
  });

  it("los nombres no se repiten entre hermanas (sin acentos ni mayúsculas), sí entre madres distintas", async () => {
    await as("admin");
    const jump = await category("Salto");
    const store = await category("Tienda");
    expect(
      await saveCategoryAction({
        category: { name: "SALTO", parentId: null, defaultBusinessUnitId: null },
      }),
    ).toMatchObject({ ok: false, code: "duplicate_name" });
    await category("Promoción", jump);
    expect(
      await saveCategoryAction({
        category: { name: "promocion", parentId: jump, defaultBusinessUnitId: null },
      }),
    ).toMatchObject({ ok: false, code: "duplicate_name" });
    expect(
      await saveCategoryAction({
        category: { name: "Promoción", parentId: store, defaultBusinessUnitId: null },
      }),
    ).toMatchObject({ ok: true });
    // Archivada, el nombre queda libre.
    const old = await category("Vieja");
    await archiveCategoryAction({ id: old });
    expect(
      await saveCategoryAction({
        category: { name: "Vieja", parentId: null, defaultBusinessUnitId: null },
      }),
    ).toMatchObject({ ok: true });
  });

  it("el orden se guarda dentro de la misma madre; una lista de otra madre no se guarda", async () => {
    await as("admin");
    const jump = await category("Salto");
    const store = await category("Tienda");
    const a = await category("Entradas", jump);
    const b = await category("Pases", jump);
    const c = await category("Promos", jump);
    const socks = await category("Medias", store);
    expect(await childrenOf(jump)).toEqual(["Entradas", "Pases", "Promos"]);

    expect(await reorderCategoriesAction({ parentId: jump, ids: [c, a, b] })).toMatchObject({
      ok: true,
    });
    expect(await childrenOf(jump)).toEqual(["Promos", "Entradas", "Pases"]);

    expect(await reorderCategoriesAction({ parentId: jump, ids: [c, a, b, socks] })).toMatchObject({
      ok: false,
      code: "stale_order",
    });
    expect(await reorderCategoriesAction({ parentId: null, ids: [store, jump] })).toMatchObject({
      ok: true,
    });

    // Una subcategoría que cambia de madre pasa al final de su lista nueva.
    expect(
      await saveCategoryAction({
        id: a,
        category: { name: "Entradas", parentId: store, defaultBusinessUnitId: null },
      }),
    ).toMatchObject({ ok: true });
    expect(await childrenOf(store)).toEqual(["Medias", "Entradas"]);
    expect(await childrenOf(jump)).toEqual(["Promos", "Pases"]);
  });

  it("no se archiva una categoría con subcategorías; sin ellas, sí", async () => {
    await as("admin");
    const jump = await category("Salto");
    const tickets = await category("Entradas", jump);
    const result = await archiveCategoryAction({ id: jump });
    expect(result).toMatchObject({ ok: false, code: "category_in_use" });
    expect(result.ok ? "" : result.message).toMatch(/^Tiene 1 subcategoría\./);

    expect(await archiveCategoryAction({ id: tickets })).toMatchObject({ ok: true });
    expect(await archiveCategoryAction({ id: jump })).toMatchObject({ ok: true });
    expect(await archiveCategoryAction({ id: jump })).toMatchObject({
      ok: false,
      code: "category_not_found",
    });
  });
});

describe("permisos", () => {
  it("sin catalog.manage no se ejecuta ninguna acción del catálogo", async () => {
    await as("admin");
    const jump = await category("Salto");
    await as("manager");
    const calls = [
      saveBusinessUnitAction({ unit: { name: "Nueva" } }),
      archiveBusinessUnitAction({ id: EVENTOS }),
      reorderBusinessUnitsAction({ ids: [EVENTOS, SALTO, TIENDA, GASTRONOMIA] }),
      saveCategoryAction({
        category: { name: "Otra", parentId: null, defaultBusinessUnitId: null },
      }),
      archiveCategoryAction({ id: jump }),
      reorderCategoriesAction({ parentId: null, ids: [jump] }),
    ];
    for (const result of await Promise.all(calls))
      expect(result).toMatchObject({ ok: false, code: "unauthorized" });
    expect(await activeUnits()).toEqual(["Salto", "Tienda", "Eventos", "Gastronomía"]);

    // Sin sesión, tampoco.
    session = null;
    expect(await saveBusinessUnitAction({ unit: { name: "Nueva" } })).toMatchObject({
      ok: false,
    });
  });

  it("por defecto lo tiene solo el admin, y el catálogo funciona sin ningún módulo prendido", async () => {
    await as("admin");
    expect(await saveBusinessUnitAction({ unit: { name: "Vouchers" } })).toMatchObject({
      ok: true,
    });
    for (const role of ["manager", "reception", "content_editor"]) {
      await as(role);
      expect(await saveBusinessUnitAction({ unit: { name: `Otra ${role}` } })).toMatchObject({
        ok: false,
      });
    }
  });
});
