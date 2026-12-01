import sharp from "sharp";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import { pages, pageVersions, roles, staffMembers } from "../../src/core/db/schema";
import { newId } from "../../src/core/ids";
import { FakeStorageProvider } from "../../src/core/providers/storage";
import { clearSettingsCache, setSetting } from "../../src/core/settings";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import { setStorage } from "../../src/core/storage";
import { createBlock, type Block } from "../../src/core/web";
import {
  getEditorState,
  listPages,
  loadPreview,
  loadPublishedHome,
  loadPublishedPage,
} from "../../src/core/web/page-store";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import {
  addVideoAction,
  deleteMediaAction,
  uploadMediaAction,
} from "../../src/modules/web/actions/media-actions";
import {
  createPageAction,
  deletePageAction,
  publishPageAction,
  saveDraftAction,
  unpublishPageAction,
  updatePageAction,
} from "../../src/modules/web/actions/page-actions";
import { getPublishedHome, getPublishedPage } from "../../src/modules/web/pages";
import { loadAdminFaq } from "../../src/modules/web/faq";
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
  clearSettingsCache();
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

const text = (body: string, heading = ""): Block => ({
  ...createBlock("text"),
  data: { heading, body },
});
const hero = (title: string, extra: Record<string, unknown> = {}): Block => ({
  ...createBlock("hero"),
  data: { mediaId: null, title, subtitle: "", buttonText: "", buttonTarget: "", ...extra },
});

async function newPage(title = "Cumpleaños", slug?: string) {
  const result = await createPageAction({ title, slug });
  if (!result.ok) throw new Error(result.message);
  return result.data.id;
}

describe("páginas: permisos y módulo", () => {
  it("sin sesión o sin el permiso no se puede tocar nada", async () => {
    expect(await createPageAction({ title: "Hola" })).toMatchObject({ ok: false });
    await as("manager");
    expect(await createPageAction({ title: "Hola" })).toMatchObject({ ok: false });
    expect(await db.select().from(pages)).toHaveLength(0);
  });

  it("con el módulo de la web apagado, ni el admin puede", async () => {
    await as("admin");
    await turnOn([]);
    expect(await createPageAction({ title: "Hola" })).toMatchObject({ ok: false });
  });
});

describe("crear y editar los datos", () => {
  it("crea la página sin publicar, con la dirección armada desde el título", async () => {
    await as("admin");
    const id = await newPage("¡Cómo llegar!");
    const [row] = await db.select().from(pages).where(eq(pages.id, id));
    expect(row).toMatchObject({
      slug: "como-llegar",
      status: "draft",
      isHome: false,
      publishedVersionId: null,
    });
    expect(row.createdBy).toBe(session!.staffMemberId);
    expect((await getEditorState(db, id))!.state).toBe("draft");
  });

  it("rechaza direcciones inválidas, reservadas o repetidas", async () => {
    await as("admin");
    await newPage("Una", "una");
    for (const slug of [
      "Con Espacios",
      "reservar",
      "admin",
      "cuenta",
      "vista-previa",
      "_next",
      "a/b",
    ])
      expect(await createPageAction({ title: "X", slug }), slug).toMatchObject({ ok: false });
    expect(await createPageAction({ title: "Otra", slug: "una" })).toMatchObject({
      ok: false,
      code: "slug_taken",
    });
    expect(await db.select().from(pages)).toHaveLength(1);
  });

  it("solo una página puede ser la de inicio", async () => {
    await as("admin");
    const a = await newPage("A", "a");
    const b = await newPage("B", "b");
    expect(await updatePageAction({ id: a, title: "A", slug: "a", isHome: true })).toMatchObject({
      ok: true,
    });
    expect(await updatePageAction({ id: b, title: "B", slug: "b", isHome: true })).toMatchObject({
      ok: true,
    });
    const rows = await db.select().from(pages);
    expect(rows.filter((r) => r.isHome).map((r) => r.slug)).toEqual(["b"]);
  });

  it("cambiar la dirección a una ocupada o reservada falla", async () => {
    await as("admin");
    const a = await newPage("A", "a");
    await newPage("B", "b");
    expect(await updatePageAction({ id: a, title: "A", slug: "b", isHome: false })).toMatchObject({
      ok: false,
      code: "slug_taken",
    });
    expect(
      await updatePageAction({ id: a, title: "A", slug: "ayuda", isHome: false }),
    ).toMatchObject({ ok: false });
  });
});

describe("borrador, publicar y versiones", () => {
  it("guardar a medio hacer es posible; publicar pide todo lo obligatorio y dice en qué bloque falta", async () => {
    await as("admin");
    const id = await newPage();
    const incomplete = [createBlock("text"), createBlock("image")];
    expect(await saveDraftAction({ id, blocks: incomplete })).toMatchObject({ ok: true });
    const result = await publishPageAction({ id, blocks: incomplete });
    expect(result).toMatchObject({ ok: false, code: "invalid_blocks" });
    if (!result.ok) expect(result.message).toContain("Bloque 1");
    expect((await getEditorState(db, id))!.page.status).toBe("draft");
  });

  it("guardar el borrador varias veces no crea versiones de más ni toca la web", async () => {
    await as("admin");
    const id = await newPage();
    for (const body of ["uno", "dos", "tres"])
      expect(await saveDraftAction({ id, blocks: [text(body)] })).toMatchObject({ ok: true });
    expect(await db.select().from(pageVersions).where(eq(pageVersions.pageId, id))).toHaveLength(1);
    expect(await loadPublishedPage(db, "cumpleanos")).toBeNull();
  });

  it("publicar muestra la página; editar después NO cambia lo publicado hasta volver a publicar", async () => {
    await as("admin");
    const id = await newPage();
    expect(
      await publishPageAction({ id, blocks: [hero("Hola"), text("Primera versión")] }),
    ).toMatchObject({ ok: true });
    let published = await loadPublishedPage(db, "cumpleanos");
    expect(published!.blocks.map((b) => b.type)).toEqual(["hero", "text"]);
    expect((await getEditorState(db, id))!.state).toBe("published");

    // Se edita y se guarda como borrador: la web sigue igual, y la página queda "con cambios".
    expect(
      await saveDraftAction({ id, blocks: [hero("Hola"), text("Segunda versión")] }),
    ).toMatchObject({ ok: true });
    published = await loadPublishedPage(db, "cumpleanos");
    expect(published!.blocks[1].data.body).toBe("Primera versión");
    const state = await getEditorState(db, id);
    expect(state!.state).toBe("changed");
    expect(state!.blocks[1].data.body).toBe("Segunda versión");
    // La vista previa muestra el borrador.
    expect((await loadPreview(db, id))!.blocks[1].data.body).toBe("Segunda versión");

    // La versión publicada nunca se editó: sigue siendo otra fila.
    const versions = await db.select().from(pageVersions).where(eq(pageVersions.pageId, id));
    expect(versions).toHaveLength(2);
    expect(versions.filter((v) => v.publishedAt !== null)).toHaveLength(1);

    expect(
      await publishPageAction({ id, blocks: [hero("Hola"), text("Segunda versión")] }),
    ).toMatchObject({ ok: true });
    published = await loadPublishedPage(db, "cumpleanos");
    expect(published!.blocks[1].data.body).toBe("Segunda versión");
    expect((await getEditorState(db, id))!.state).toBe("published");
  });

  it("los bloques ocultos no se muestran en la web pero siguen en el editor", async () => {
    await as("admin");
    const id = await newPage();
    const hidden = { ...text("Oculto"), visible: false };
    await publishPageAction({ id, blocks: [text("Visible"), hidden] });
    expect((await loadPublishedPage(db, "cumpleanos"))!.blocks).toHaveLength(1);
    expect((await getEditorState(db, id))!.blocks).toHaveLength(2);
  });

  it("sacar de la web la oculta y volver a publicar la muestra", async () => {
    await as("admin");
    const id = await newPage();
    await publishPageAction({ id, blocks: [text("Hola")] });
    expect(await unpublishPageAction({ id })).toMatchObject({ ok: true });
    expect(await loadPublishedPage(db, "cumpleanos")).toBeNull();
    expect((await getEditorState(db, id))!.state).toBe("draft");
    await publishPageAction({ id, blocks: [text("Hola")] });
    expect(await loadPublishedPage(db, "cumpleanos")).not.toBeNull();
  });

  it("la página de inicio publicada se encuentra, y sin ella no hay", async () => {
    await as("admin");
    const id = await newPage("Inicio", "inicio");
    await updatePageAction({ id, title: "Inicio", slug: "inicio", isHome: true });
    expect(await loadPublishedHome(db)).toBeNull();
    await publishPageAction({ id, blocks: [hero("Bienvenidos")] });
    expect((await loadPublishedHome(db))!.page.slug).toBe("inicio");
    expect((await getPublishedHome(db))!.blocks).toHaveLength(1);
  });

  it("con el módulo apagado la web no muestra páginas, aunque estén publicadas", async () => {
    await as("admin");
    const id = await newPage();
    await publishPageAction({ id, blocks: [text("Hola")] });
    expect(await getPublishedPage("cumpleanos", db)).not.toBeNull();
    await turnOn([]);
    expect(await getPublishedPage("cumpleanos", db)).toBeNull();
  });

  it("borra la página con todas sus versiones; una que no existe da error", async () => {
    await as("admin");
    const id = await newPage();
    await publishPageAction({ id, blocks: [text("Hola")] });
    expect(await deletePageAction({ id })).toMatchObject({ ok: true });
    expect(await db.select().from(pages)).toHaveLength(0);
    expect(await db.select().from(pageVersions)).toHaveLength(0);
    expect(await deletePageAction({ id })).toMatchObject({ ok: false, code: "not_found" });
    expect(await saveDraftAction({ id, blocks: [] })).toMatchObject({
      ok: false,
      code: "not_found",
    });
  });

  it("la lista muestra el estado de cada página", async () => {
    await as("admin");
    const a = await newPage("A", "a");
    const b = await newPage("B", "b");
    await publishPageAction({ id: b, blocks: [text("x")] });
    await saveDraftAction({ id: b, blocks: [text("y")] });
    const list = await listPages(db);
    expect(list.find((p) => p.id === a)!.state).toBe("draft");
    expect(list.find((p) => p.id === b)!.state).toBe("changed");
  });
});

describe("los bloques y los medios", () => {
  const photo = async () =>
    new File(
      [
        await sharp({ create: { width: 800, height: 400, channels: 3, background: "#369" } })
          .jpeg()
          .toBuffer(),
      ],
      "f.jpg",
      {
        type: "image/jpeg",
      },
    );

  it("un medio que no existe no se puede usar, ni un video en un bloque de imagen", async () => {
    await as("admin");
    const id = await newPage();
    const image = {
      ...createBlock("image"),
      data: { mediaId: newId(), caption: "", linkTarget: "" },
    };
    expect(await saveDraftAction({ id, blocks: [image] })).toMatchObject({
      ok: false,
      code: "invalid_blocks",
    });

    const video = await addVideoAction({ url: "https://youtu.be/dQw4w9WgXcQ" });
    if (!video.ok) throw new Error(video.message);
    const withVideo = {
      ...createBlock("image"),
      data: { mediaId: video.data.id, caption: "", linkTarget: "" },
    };
    const result = await saveDraftAction({ id, blocks: [withVideo] });
    expect(result).toMatchObject({ ok: false });
    // En una portada, el video sí se acepta.
    expect(
      await saveDraftAction({ id, blocks: [hero("Mirá", { mediaId: video.data.id })] }),
    ).toMatchObject({ ok: true });
  });

  it("un medio usado en un borrador o en lo publicado no se borra; al sacarlo, sí", async () => {
    await as("admin");
    const uploaded = await uploadMediaAction({ file: await photo() });
    if (!uploaded.ok) throw new Error(uploaded.message);
    const mediaId = uploaded.data.id;
    const id = await newPage("Mi página", "mi-pagina");
    const withImage = { ...createBlock("image"), data: { mediaId, caption: "", linkTarget: "" } };

    // En el borrador.
    await saveDraftAction({ id, blocks: [withImage] });
    const attempt = await deleteMediaAction({ id: mediaId });
    expect(attempt).toMatchObject({ ok: false, code: "in_use" });
    if (!attempt.ok) expect(attempt.message).toContain("Mi página");

    // En lo publicado.
    await publishPageAction({ id, blocks: [withImage] });
    expect(await deleteMediaAction({ id: mediaId })).toMatchObject({ ok: false, code: "in_use" });

    // Se saca del borrador pero sigue en lo publicado: sigue en uso.
    await saveDraftAction({ id, blocks: [text("sin imagen")] });
    expect(await deleteMediaAction({ id: mediaId })).toMatchObject({ ok: false, code: "in_use" });

    // Se publica sin la imagen: ya no está en uso.
    await publishPageAction({ id, blocks: [text("sin imagen")] });
    expect(await deleteMediaAction({ id: mediaId })).toMatchObject({ ok: true });
  });

  it("si un medio se borrara, la página sigue dibujándose y omite lo que falta", async () => {
    await as("admin");
    const uploaded = await uploadMediaAction({ file: await photo() });
    if (!uploaded.ok) throw new Error(uploaded.message);
    const id = await newPage();
    const withImage = {
      ...createBlock("image"),
      data: { mediaId: uploaded.data.id, caption: "x", linkTarget: "" },
    };
    await publishPageAction({ id, blocks: [withImage, text("Sigue")] });
    // Se fuerza el borrado por fuera de la regla (como un error de datos).
    await db.execute(`DELETE FROM media_assets WHERE id = '${uploaded.data.id}'`);
    const content = await getPublishedPage("cumpleanos", db);
    expect(content!.blocks).toHaveLength(2);
    expect(content!.media[uploaded.data.id]).toBeUndefined();
  });
});

describe("bloques de contenido en una página", () => {
  const photo = async () =>
    new File(
      [
        await sharp({ create: { width: 800, height: 400, channels: 3, background: "#963" } })
          .jpeg()
          .toBuffer(),
      ],
      "f.jpg",
      {
        type: "image/jpeg",
      },
    );
  const block = (
    type: Parameters<typeof createBlock>[0],
    data: Record<string, unknown>,
  ): Block => ({
    ...createBlock(type),
    data,
  });

  it("se publica una página con todos los tipos de bloque nuevos y se dibuja completa", async () => {
    await as("admin");
    const uploaded = await uploadMediaAction({ file: await photo() });
    if (!uploaded.ok) throw new Error(uploaded.message);
    const mediaId = uploaded.data.id;
    const id = await newPage("Todo", "todo");
    const blocks = [
      block("cards", {
        heading: "Accesos",
        items: [{ mediaId, title: "Cumples", text: "", linkTarget: "/cumples" }],
      }),
      block("attractions", {
        heading: "",
        items: [{ mediaId, name: "Trampolín", description: "" }],
      }),
      block("gallery", { heading: "", mediaIds: [mediaId] }),
      block("events", {
        title: "Eventos",
        body: "Texto",
        mediaId,
        buttonText: "",
        buttonTarget: "",
      }),
      block("faq", { heading: "", sectionRef: "system:account" }),
      block("contact", { heading: "Contacto", showHours: true, showSocial: true }),
      block("booking", { heading: "", text: "", buttonText: "Reservar" }),
      block("inquiry", { heading: "Escribinos", intro: "" }),
    ];
    expect(await publishPageAction({ id, blocks })).toMatchObject({ ok: true });
    const content = await getPublishedPage("todo", db);
    expect(content!.blocks.map((b) => b.type)).toEqual(blocks.map((b) => b.type));
    expect(content!.media[mediaId]).toBeDefined();
  });

  it("el contexto trae las preguntas solo si hay un bloque que las usa, y la reserva de la configuración", async () => {
    await as("admin");
    await setSetting(
      "business.web",
      { bookingUrl: "/reservar", whatsappFloating: false, footerNote: "" },
      "test",
      db,
    );
    await setSetting(
      "business.contact",
      { phone: "11 5555-0000", whatsapp: "11 5555-0000", email: "", address: "Calle 1" },
      "test",
      db,
    );
    clearSettingsCache();
    await loadAdminFaq(db);
    const withFaq = await newPage("Con preguntas", "con-preguntas");
    await publishPageAction({
      id: withFaq,
      blocks: [block("faq", { heading: "", sectionRef: "system:account" })],
    });
    const withoutFaq = await newPage("Sin preguntas", "sin-preguntas");
    await publishPageAction({ id: withoutFaq, blocks: [text("hola")] });

    const a = await getPublishedPage("con-preguntas", db);
    expect(a!.context.faq.length).toBeGreaterThan(0);
    expect(a!.context.bookingUrl).toBe("/reservar");
    // El enlace de WhatsApp del contacto está aunque el botón flotante esté apagado.
    expect(a!.context.whatsappUrl).toBe("https://wa.me/1155550000");
    expect(a!.context.contact.address).toBe("Calle 1");
    const b = await getPublishedPage("sin-preguntas", db);
    expect(b!.context.faq).toEqual([]);
  });

  it("en una galería, una tarjeta o un evento solo se aceptan fotos: un video se rechaza", async () => {
    await as("admin");
    const video = await addVideoAction({ url: "https://youtu.be/dQw4w9WgXcQ" });
    if (!video.ok) throw new Error(video.message);
    const id = await newPage();
    for (const candidate of [
      block("gallery", { heading: "", mediaIds: [video.data.id] }),
      block("cards", {
        heading: "",
        items: [{ mediaId: video.data.id, title: "x", text: "", linkTarget: "" }],
      }),
      block("events", {
        title: "x",
        body: "",
        mediaId: video.data.id,
        buttonText: "",
        buttonTarget: "",
      }),
    ]) {
      expect(await saveDraftAction({ id, blocks: [candidate] }), candidate.type).toMatchObject({
        ok: false,
        code: "invalid_blocks",
      });
    }
  });

  it("una foto usada en una galería (lista de fotos) cuenta como en uso y no se borra", async () => {
    await as("admin");
    const uploaded = await uploadMediaAction({ file: await photo() });
    if (!uploaded.ok) throw new Error(uploaded.message);
    const id = await newPage("Galería", "galeria");
    await saveDraftAction({
      id,
      blocks: [block("gallery", { heading: "", mediaIds: [uploaded.data.id] })],
    });
    const result = await deleteMediaAction({ id: uploaded.data.id });
    expect(result).toMatchObject({ ok: false, code: "in_use" });
    if (!result.ok) expect(result.message).toContain("Galería");
  });

  it("un bloque con una sección de preguntas inválida no se guarda", async () => {
    await as("admin");
    const id = await newPage();
    expect(
      await saveDraftAction({
        id,
        blocks: [block("faq", { heading: "", sectionRef: "<script>" })],
      }),
    ).toMatchObject({ ok: false });
  });
});
