import sharp from "sharp";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import { banners, pages, roles, staffMembers } from "../../src/core/db/schema";
import { newId } from "../../src/core/ids";
import { FakeStorageProvider } from "../../src/core/providers/storage";
import { clearSettingsCache, setSetting } from "../../src/core/settings";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import { setStorage } from "../../src/core/storage";
import { createBlock, setContentCacheTtl, type Block } from "../../src/core/web";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import {
  saveBannerAction,
  setBannerActiveAction,
} from "../../src/modules/web/actions/banner-actions";
import { deleteMediaAction, uploadMediaAction } from "../../src/modules/web/actions/media-actions";
import {
  createPageAction,
  deletePageAction,
  publishPageAction,
  unpublishPageAction,
  updatePageAction,
} from "../../src/modules/web/actions/page-actions";
import { saveNavItemAction } from "../../src/modules/web/actions/navigation-actions";
import { getActiveBanners } from "../../src/modules/web/banners";
import { getPublishedHome, getPublishedPage } from "../../src/modules/web/pages";
import { getPublicSite } from "../../src/modules/web/public-site";
import {
  getLocalBusinessJsonLd,
  homeFallbackMetadata,
  pageMetadata,
} from "../../src/modules/web/seo";
import sitemap from "../../src/app/sitemap";
import { createTestDb, truncateAll } from "../helpers/db";

const testDb = createTestDb();
const { db } = testDb;
let session: StaffSession | null = null;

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
      isModuleEnabled: async () => true,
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

const text = (body: string): Block => ({ ...createBlock("text"), data: { heading: "", body } });
const photo = async () =>
  new File(
    [
      await sharp({ create: { width: 1200, height: 630, channels: 3, background: "#369" } })
        .jpeg()
        .toBuffer(),
    ],
    "f.jpg",
    {
      type: "image/jpeg",
    },
  );

async function publishedPage(
  title = "Cumpleaños",
  slug = "cumpleanos",
  body = "Festejá con **todo** incluido",
) {
  const created = await createPageAction({ title, slug });
  if (!created.ok) throw new Error(created.message);
  const published = await publishPageAction({ id: created.data.id, blocks: [text(body)] });
  if (!published.ok) throw new Error(published.message);
  return created.data.id;
}

describe("caché de contenido: lo que se edita se ve al instante", () => {
  it("sin vaciarla, lo leído se guarda; publicar, despublicar y borrar la vacían", async () => {
    await asAdmin();
    const id = await publishedPage();
    setContentCacheTtl(30_000);
    expect((await getPublishedPage("cumpleanos", db))?.blocks).toHaveLength(1);
    // Un cambio por fuera de las acciones (directo a la base) no se ve mientras la caché esté vigente: así se sabe que guarda.
    await db.update(pages).set({ status: "draft" }).where(eq(pages.id, id));
    expect(await getPublishedPage("cumpleanos", db)).not.toBeNull();

    // Pero toda acción que cambia lo público la vacía: despublicar se ve en el pedido siguiente.
    expect(await unpublishPageAction({ id })).toMatchObject({ ok: true });
    expect(await getPublishedPage("cumpleanos", db)).toBeNull();
    expect(await publishPageAction({ id, blocks: [text("Nueva versión")] })).toMatchObject({
      ok: true,
    });
    expect((await getPublishedPage("cumpleanos", db))?.blocks[0].data.body).toBe("Nueva versión");
    expect(await deletePageAction({ id })).toMatchObject({ ok: true });
    expect(await getPublishedPage("cumpleanos", db)).toBeNull();
  });

  it("guardar un borrador NO vacía la caché (no cambia lo público)", async () => {
    await asAdmin();
    const id = await publishedPage();
    setContentCacheTtl(30_000);
    await getPublishedPage("cumpleanos", db);
    await db.update(pages).set({ status: "draft" }).where(eq(pages.id, id)); // marcador: si se releyera, daría null
    const { saveDraftAction } = await import("../../src/modules/web/actions/page-actions");
    expect(await saveDraftAction({ id, blocks: [text("Borrador")] })).toMatchObject({ ok: true });
    expect(await getPublishedPage("cumpleanos", db)).not.toBeNull();
  });

  it("cambiar la página de inicio, el menú y los datos del negocio se ve al instante", async () => {
    await asAdmin();
    const id = await publishedPage("Inicio", "inicio");
    setContentCacheTtl(30_000);
    expect(await getPublishedHome(db)).toBeNull();
    await updatePageAction({ id, title: "Inicio", slug: "inicio", isHome: true });
    expect((await getPublishedHome(db))?.page.slug).toBe("inicio");

    expect((await getPublicSite()).menu.map((m) => m.label)).toEqual([
      "Inicio",
      "Preguntas frecuentes",
      "Contacto",
    ]);
    await saveNavItemAction({
      item: { location: "header", label: "Promos", kind: "url", pageId: null, url: "/promos" },
    });
    expect((await getPublicSite()).menu.map((m) => m.label)).toEqual(["Promos"]);

    const { saveIdentityAction } =
      await import("../../src/modules/settings/actions/settings-actions");
    expect((await getPublicSite()).brandName).toBe("Mi negocio");
    await saveIdentityAction({ name: "Salto Alto" });
    expect((await getPublicSite()).brandName).toBe("Salto Alto");
  });

  it("un banner nuevo, apagado o borrado se ve al instante, y el sitio vale hasta que cambie el próximo banner", async () => {
    await asAdmin();
    setContentCacheTtl(30_000);
    expect((await getPublicSite()).banner).toBeNull();
    const created = await saveBannerAction({
      banner: {
        title: "Verano",
        placement: "site_top",
        imageDesktopId: null,
        imageMobileId: null,
        text: "Promo",
        buttonText: "",
        buttonTarget: "",
        startsAt: "",
        endsAt: "",
        priority: 0,
        active: true,
      },
    });
    if (!created.ok) throw new Error(created.message);
    expect((await getPublicSite()).banner?.text).toBe("Promo");
    await setBannerActiveAction({ id: created.data.id, active: false });
    expect((await getPublicSite()).banner).toBeNull();

    // El próximo cambio (cuando termina un banner) se calcula, para que la caché no pase de ahí.
    const end = new Date(Date.now() + 3_600_000);
    await db
      .update(banners)
      .set({ active: true, endsAt: end })
      .where(eq(banners.id, created.data.id));
    expect((await getActiveBanners(db)).nextChange?.getTime()).toBe(end.getTime());
  });
});

describe("direcciones inventadas", () => {
  it("una dirección que no puede ser de una página no se busca ni se guarda en la caché", async () => {
    await asAdmin();
    await publishedPage();
    setContentCacheTtl(30_000);
    for (const slug of [
      "../x",
      "Cumpleanos",
      ".well-known",
      "a/b",
      "x".repeat(200),
      "",
      "%2e%2e",
      "admin",
    ])
      expect(await getPublishedPage(slug, db), slug).toBeNull();
    // Y la página de verdad sigue andando.
    expect(await getPublishedPage("cumpleanos", db)).not.toBeNull();
  });
});

describe("SEO por página", () => {
  it("guarda el título, la descripción y la imagen para compartir; sin mandarlos, no los toca; vacíos, los borra", async () => {
    await asAdmin();
    const uploaded = await uploadMediaAction({ file: await photo() });
    if (!uploaded.ok) throw new Error(uploaded.message);
    const id = await publishedPage();
    expect(
      await updatePageAction({
        id,
        title: "Cumpleaños",
        slug: "cumpleanos",
        isHome: false,
        seoTitle: "  Fiestas infantiles  ",
        seoDescription: "Festejá el cumple de tus hijos",
        seoImageId: uploaded.data.id,
      }),
    ).toMatchObject({ ok: true });
    let [row] = await db.select().from(pages).where(eq(pages.id, id));
    expect(row).toMatchObject({
      seoTitle: "Fiestas infantiles",
      seoDescription: "Festejá el cumple de tus hijos",
      seoImageId: uploaded.data.id,
    });
    await updatePageAction({ id, title: "Cumpleaños 2", slug: "cumpleanos", isHome: false });
    [row] = await db.select().from(pages).where(eq(pages.id, id));
    expect(row.seoTitle).toBe("Fiestas infantiles");
    await updatePageAction({
      id,
      title: "Cumpleaños",
      slug: "cumpleanos",
      isHome: false,
      seoTitle: "",
      seoDescription: "",
      seoImageId: null,
    });
    [row] = await db.select().from(pages).where(eq(pages.id, id));
    expect(row).toMatchObject({ seoTitle: null, seoDescription: null, seoImageId: null });
  });

  it("respeta los límites y la imagen tiene que existir y ser una foto", async () => {
    await asAdmin();
    const id = await publishedPage();
    const base = { id, title: "Cumpleaños", slug: "cumpleanos", isHome: false };
    expect(await updatePageAction({ ...base, seoTitle: "x".repeat(71) })).toMatchObject({
      ok: false,
    });
    expect(await updatePageAction({ ...base, seoDescription: "x".repeat(161) })).toMatchObject({
      ok: false,
    });
    expect(await updatePageAction({ ...base, seoImageId: newId() })).toMatchObject({
      ok: false,
      code: "media_missing",
    });
    const { addVideoAction } = await import("../../src/modules/web/actions/media-actions");
    const video = await addVideoAction({ url: "https://youtu.be/dQw4w9WgXcQ" });
    if (!video.ok) throw new Error(video.message);
    expect(await updatePageAction({ ...base, seoImageId: video.data.id })).toMatchObject({
      ok: false,
      code: "media_not_image",
    });
  });

  it("la imagen para compartir cuenta como en uso: no se borra de la biblioteca", async () => {
    await asAdmin();
    const uploaded = await uploadMediaAction({ file: await photo() });
    if (!uploaded.ok) throw new Error(uploaded.message);
    const id = await publishedPage();
    await updatePageAction({
      id,
      title: "Cumpleaños",
      slug: "cumpleanos",
      isHome: false,
      seoImageId: uploaded.data.id,
    });
    const result = await deleteMediaAction({ id: uploaded.data.id });
    expect(result).toMatchObject({ ok: false, code: "in_use" });
    if (!result.ok) expect(result.message).toContain("imagen para compartir");
  });

  it("los metadatos usan lo propio; si falta, el título de la página y el comienzo del texto; y traen la imagen", async () => {
    await asAdmin();
    await setSetting("business.identity", { name: "Salto Alto" }, "test", db);
    clearSettingsCache();
    const uploaded = await uploadMediaAction({ file: await photo() });
    if (!uploaded.ok) throw new Error(uploaded.message);
    const id = await publishedPage();

    let content = (await getPublishedPage("cumpleanos", db))!;
    let meta = await pageMetadata(content);
    expect(meta.title).toEqual({ absolute: "Cumpleaños | Salto Alto" });
    expect(meta.description).toBe("Festejá con todo incluido");
    expect(meta.alternates?.canonical).toBe("/cumpleanos");
    expect(meta.twitter).toMatchObject({ card: "summary" });

    await updatePageAction({
      id,
      title: "Cumpleaños",
      slug: "cumpleanos",
      isHome: false,
      seoTitle: "Fiestas infantiles",
      seoDescription: "Descripción propia",
      seoImageId: uploaded.data.id,
    });
    content = (await getPublishedPage("cumpleanos", db))!;
    meta = await pageMetadata(content);
    expect(meta.title).toEqual({ absolute: "Fiestas infantiles | Salto Alto" });
    expect(meta.description).toBe("Descripción propia");
    expect(meta.twitter).toMatchObject({ card: "summary_large_image" });
    const og = meta.openGraph as { images?: { url: string; width?: number }[]; title?: string };
    expect(og.title).toBe("Fiestas infantiles | Salto Alto");
    expect(og.images?.[0].url).toContain("/media/");
    expect(og.images?.[0].width).toBe(1200);
  });

  it("la portada provisoria usa el nombre del negocio y su nota", async () => {
    await setSetting("business.identity", { name: "Salto Alto" }, "test", db);
    await setSetting(
      "business.web",
      { bookingUrl: "", whatsappFloating: true, footerNote: "Saltá en familia" },
      "test",
      db,
    );
    clearSettingsCache();
    const meta = await homeFallbackMetadata();
    expect(meta.title).toEqual({ absolute: "Salto Alto" });
    expect(meta.description).toBe("Saltá en familia");
  });
});

describe("sitemap y datos estructurados", () => {
  it("el sitemap lista el inicio y las páginas publicadas, no las sin publicar, y la de inicio como «/»", async () => {
    await asAdmin();
    await publishedPage("Cumpleaños", "cumpleanos");
    const draft = await createPageAction({ title: "Borrador", slug: "borrador" });
    if (!draft.ok) throw new Error(draft.message);
    const home = await publishedPage("Inicio", "inicio");
    await updatePageAction({ id: home, title: "Inicio", slug: "inicio", isHome: true });
    const urls = (await sitemap()).map(
      (entry) => entry.url.replace(/^https?:\/\/[^/]+/, "") || "/",
    );
    expect(urls.sort()).toEqual(["/", "/cumpleanos", "/preguntas-frecuentes"].sort());
    expect(urls).not.toContain("/borrador");
    expect(urls).not.toContain("/inicio");
    const entry = (await sitemap()).find((e) => e.url.endsWith("/cumpleanos"));
    expect(entry?.lastModified).toBeInstanceOf(Date);
  });

  it("con el módulo de la web apagado el sitemap es solo el inicio", async () => {
    await asAdmin();
    await publishedPage();
    await setSetting("platform.modules", [], "test", db);
    clearSettingsCache();
    expect((await sitemap()).map((e) => e.url.replace(/^https?:\/\/[^/]+/, "") || "/")).toEqual([
      "/",
    ]);
  });

  it("los datos del negocio incluyen lo cargado y escapan lo peligroso", async () => {
    await setSetting("business.identity", { name: "Salto </script> Alto" }, "test", db);
    await setSetting(
      "business.contact",
      { phone: "11 5555-0000", whatsapp: "", email: "hola@ejemplo.com", address: "Calle 1" },
      "test",
      db,
    );
    await setSetting(
      "business.social",
      { instagram: "@saltoalto", facebook: "", tiktok: "" },
      "test",
      db,
    );
    clearSettingsCache();
    const raw = await getLocalBusinessJsonLd();
    expect(raw).not.toContain("<");
    const data = JSON.parse(raw);
    expect(data["@type"]).toBe("LocalBusiness");
    expect(data.name).toBe("Salto </script> Alto");
    expect(data.telephone).toBe("11 5555-0000");
    expect(data.sameAs).toEqual(["https://www.instagram.com/saltoalto"]);
    expect(data.url).toBe("http://localhost:3000");
  });
});
