import sharp from "sharp";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import { banners, locations, roles, staffMembers } from "../../src/core/db/schema";
import { newId } from "../../src/core/ids";
import { FakeStorageProvider } from "../../src/core/providers/storage";
import { clearSettingsCache, setSetting } from "../../src/core/settings";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import { setStorage } from "../../src/core/storage";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import {
  deleteBannerAction,
  saveBannerAction,
  setBannerActiveAction,
} from "../../src/modules/web/actions/banner-actions";
import {
  addVideoAction,
  deleteMediaAction,
  uploadMediaAction,
} from "../../src/modules/web/actions/media-actions";
import { getActiveBanners, listBanners } from "../../src/modules/web/banners";
import { getPublicSite } from "../../src/modules/web/public-site";
import { createTestDb, truncateAll } from "../helpers/db";

const testDb = createTestDb();
const { db } = testDb;
let session: StaffSession | null = null;
let modules: string[] = [];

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
const turnOn = async (list: string[]) => {
  modules = list;
  await setSetting("platform.modules", list as never, "test", db);
  clearSettingsCache();
};

beforeEach(async () => {
  await truncateAll(testDb);
  await applyPermissionDefaults(db);
  await turnOn(["cms"]);
  setStorage(new FakeStorageProvider());
  session = null;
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
  setStorage();
  await testDb.pool.end();
});

const form = (over: Record<string, unknown> = {}) => ({
  title: "Verano",
  placement: "site_top" as const,
  imageDesktopId: null,
  imageMobileId: null,
  text: "Promo de verano",
  buttonText: "",
  buttonTarget: "",
  startsAt: "",
  endsAt: "",
  priority: 0,
  active: true,
  ...over,
});
const save = async (over: Record<string, unknown> = {}, id?: string) => {
  const result = await saveBannerAction({ id, banner: form(over) });
  if (!result.ok) throw new Error(result.message);
  return result.data.id;
};
const photo = async () =>
  new File(
    [
      await sharp({ create: { width: 800, height: 300, channels: 3, background: "#c63" } })
        .jpeg()
        .toBuffer(),
    ],
    "f.jpg",
    {
      type: "image/jpeg",
    },
  );

describe("banners: permisos y módulo", () => {
  it("sin sesión o sin el permiso no se puede crear, apagar ni borrar", async () => {
    expect(await saveBannerAction({ banner: form() })).toMatchObject({ ok: false });
    await as("manager");
    expect(await saveBannerAction({ banner: form() })).toMatchObject({ ok: false });
    await as("admin");
    const id = await save();
    await as("manager");
    expect(await setBannerActiveAction({ id, active: false })).toMatchObject({ ok: false });
    expect(await deleteBannerAction({ id })).toMatchObject({ ok: false });
    expect(await db.select().from(banners)).toHaveLength(1);
  });

  it("con el módulo de la web apagado, ni el admin puede, y la web no muestra banners", async () => {
    await as("admin");
    await save();
    await turnOn([]);
    expect(await saveBannerAction({ banner: form() })).toMatchObject({ ok: false });
    expect(await getActiveBanners(db)).toEqual({ siteTop: null, homeTop: null, nextChange: null });
  });
});

describe("crear y editar", () => {
  it("guarda las fechas como las escribió la persona (hora de Buenos Aires) en UTC, y las devuelve igual", async () => {
    await as("admin");
    const id = await save({ startsAt: "2026-12-24T09:30", endsAt: "2026-12-26T23:00" });
    const [row] = await db.select().from(banners).where(eq(banners.id, id));
    expect(row.startsAt?.toISOString()).toBe("2026-12-24T12:30:00.000Z");
    expect(row.endsAt?.toISOString()).toBe("2026-12-27T02:00:00.000Z");
    expect(row.createdBy).toBe(session!.staffMemberId);
    const { items, timeZone } = await listBanners(db);
    expect(timeZone).toBe("America/Argentina/Buenos_Aires");
    expect(items[0].startsAtLocal).toBe("2026-12-24T09:30");
    expect(items[0].endsAtLocal).toBe("2026-12-26T23:00");
  });

  it("usa la zona horaria de la sede del negocio", async () => {
    await as("admin");
    await db.insert(locations).values({ id: newId(), name: "Sede", timezone: "Europe/Madrid" });
    const id = await save({ startsAt: "2026-07-01T12:00" });
    const [row] = await db.select().from(banners).where(eq(banners.id, id));
    expect(row.startsAt?.toISOString()).toBe("2026-07-01T10:00:00.000Z");
  });

  it("rechaza un final anterior al comienzo, fechas inválidas y datos fuera de límite", async () => {
    await as("admin");
    expect(
      await saveBannerAction({
        banner: form({ startsAt: "2026-12-26T10:00", endsAt: "2026-12-24T10:00" }),
      }),
    ).toMatchObject({
      ok: false,
      code: "invalid_window",
    });
    expect(await saveBannerAction({ banner: form({ startsAt: "mañana" }) })).toMatchObject({
      ok: false,
      code: "invalid_date",
    });
    for (const bad of [
      { text: "" },
      { title: "" },
      { buttonText: "Ver" },
      { buttonText: "Ver", buttonTarget: "javascript:alert(1)" },
      { priority: 500 },
    ])
      expect(await saveBannerAction({ banner: form(bad) }), JSON.stringify(bad)).toMatchObject({
        ok: false,
      });
    expect(await db.select().from(banners)).toHaveLength(0);
  });

  it("edita un banner existente; uno que no existe da error", async () => {
    await as("admin");
    const id = await save();
    expect(
      await saveBannerAction({ id, banner: form({ title: "Nuevo", priority: 7, active: false }) }),
    ).toMatchObject({ ok: true });
    const [row] = await db.select().from(banners).where(eq(banners.id, id));
    expect(row).toMatchObject({ title: "Nuevo", priority: 7, active: false });
    expect(await saveBannerAction({ id: newId(), banner: form() })).toMatchObject({
      ok: false,
      code: "not_found",
    });
  });

  it("las fotos tienen que existir y ser fotos", async () => {
    await as("admin");
    expect(await saveBannerAction({ banner: form({ imageDesktopId: newId() }) })).toMatchObject({
      ok: false,
      code: "media_missing",
    });
    const video = await addVideoAction({ url: "https://youtu.be/dQw4w9WgXcQ" });
    if (!video.ok) throw new Error(video.message);
    expect(
      await saveBannerAction({ banner: form({ imageMobileId: video.data.id }) }),
    ).toMatchObject({ ok: false, code: "media_not_image" });
    expect(await db.select().from(banners)).toHaveLength(0);
  });
});

describe("qué banner se ve y cuándo", () => {
  const NOW = new Date("2026-12-25T15:00:00.000Z"); // 12:00 en Buenos Aires

  it("se ve el vigente de mayor prioridad de cada ubicación; el programado, el vencido y el apagado no", async () => {
    await as("admin");
    await save({ title: "Bajo", text: "Bajo", priority: 1 });
    await save({ title: "Alto", text: "Alto", priority: 9 });
    await save({
      title: "Programado",
      text: "Programado",
      priority: 99,
      startsAt: "2026-12-30T00:00",
    });
    await save({ title: "Vencido", text: "Vencido", priority: 98, endsAt: "2026-12-20T00:00" });
    await save({ title: "Apagado", text: "Apagado", priority: 97, active: false });
    await save({ title: "Inicio", text: "Del inicio", placement: "home_top" });
    const active = await getActiveBanners(db, NOW);
    expect(active.siteTop?.text).toBe("Alto");
    expect(active.homeTop?.text).toBe("Del inicio");
  });

  it("aparece y desaparece solo, según la hora", async () => {
    await as("admin");
    await save({ text: "Navidad", startsAt: "2026-12-24T09:00", endsAt: "2026-12-25T18:00" });
    const before = new Date("2026-12-24T11:59:00.000Z"); // 08:59 en Buenos Aires
    const during = new Date("2026-12-24T12:00:00.000Z"); // 09:00
    const after = new Date("2026-12-25T21:00:00.000Z"); // 18:00
    expect((await getActiveBanners(db, before)).siteTop).toBeNull();
    expect((await getActiveBanners(db, during)).siteTop?.text).toBe("Navidad");
    expect((await getActiveBanners(db, after)).siteTop).toBeNull();
  });

  it("la lista muestra el estado de cada uno, los que se ven primero", async () => {
    await as("admin");
    await save({ title: "Vencido", endsAt: "2026-12-20T00:00" });
    await save({ title: "Programado", startsAt: "2026-12-30T00:00" });
    await save({ title: "Vigente" });
    await save({ title: "Apagado", active: false });
    const { items } = await listBanners(db, NOW);
    expect(items.map((i) => `${i.title}:${i.state}`)).toEqual([
      "Vigente:live",
      "Programado:scheduled",
      "Apagado:inactive",
      "Vencido:expired",
    ]);
  });

  it("apagar y volver a prender cambia lo que se ve; borrar lo saca", async () => {
    await as("admin");
    const id = await save({ text: "Promo" });
    expect((await getActiveBanners(db, NOW)).siteTop?.text).toBe("Promo");
    expect(await setBannerActiveAction({ id, active: false })).toMatchObject({ ok: true });
    expect((await getActiveBanners(db, NOW)).siteTop).toBeNull();
    expect(await setBannerActiveAction({ id, active: true })).toMatchObject({ ok: true });
    expect(await deleteBannerAction({ id })).toMatchObject({ ok: true });
    expect((await getActiveBanners(db, NOW)).siteTop).toBeNull();
    expect(await deleteBannerAction({ id })).toMatchObject({ ok: false, code: "not_found" });
  });

  it("si falta una de las dos fotos, se usa la otra en los dos tamaños", async () => {
    await as("admin");
    const uploaded = await uploadMediaAction({ file: await photo() });
    if (!uploaded.ok) throw new Error(uploaded.message);
    await save({ imageDesktopId: uploaded.data.id, text: "" });
    const banner = (await getActiveBanners(db, NOW)).siteTop!;
    expect(banner.desktop?.id).toBe(uploaded.data.id);
    expect(banner.mobile?.id).toBe(uploaded.data.id);
  });

  it("los datos de la web pública incluyen el banner de todas las páginas y el del inicio", async () => {
    await as("admin");
    await save({ text: "En todas" });
    await save({ text: "Solo inicio", placement: "home_top" });
    const site = await getPublicSite();
    expect(site.banner?.text).toBe("En todas");
    expect(site.homeBanner?.text).toBe("Solo inicio");
  });
});

describe("fotos de un banner", () => {
  it("una foto usada por un banner (aunque esté apagado) no se borra de la biblioteca; al sacarla, sí", async () => {
    await as("admin");
    const uploaded = await uploadMediaAction({ file: await photo() });
    if (!uploaded.ok) throw new Error(uploaded.message);
    const bannerId = await save({
      title: "Con foto",
      imageMobileId: uploaded.data.id,
      active: false,
    });
    const result = await deleteMediaAction({ id: uploaded.data.id });
    expect(result).toMatchObject({ ok: false, code: "in_use" });
    if (!result.ok) expect(result.message).toContain("Con foto");
    expect(await deleteBannerAction({ id: bannerId })).toMatchObject({ ok: true });
    expect(await deleteMediaAction({ id: uploaded.data.id })).toMatchObject({ ok: true });
  });
});
