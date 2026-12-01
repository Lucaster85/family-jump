import sharp from "sharp";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import { mediaAssets, roles, staffMembers } from "../../src/core/db/schema";
import { newId } from "../../src/core/ids";
import { FakeStorageProvider } from "../../src/core/providers/storage";
import { clearSettingsCache, setSetting } from "../../src/core/settings";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import { setStorage } from "../../src/core/storage";
import { MEDIA_USAGE_CHECKS } from "../../src/core/web";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import {
  addVideoAction,
  deleteMediaAction,
  updateMediaAction,
  uploadMediaAction,
} from "../../src/modules/web/actions/media-actions";
import { listMedia, toMediaView } from "../../src/modules/web/media";
import { createTestDb, truncateAll } from "../helpers/db";

const testDb = createTestDb();
const { db } = testDb;
let session: StaffSession | null = null;
let modules: string[] = [];
let storage = new FakeStorageProvider();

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
  modules = ["cms"];
  await setSetting("platform.modules", ["cms"], "test", db);
  clearSettingsCache();
  storage = new FakeStorageProvider();
  setStorage(storage);
  session = null;
  MEDIA_USAGE_CHECKS.length = 0;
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
  MEDIA_USAGE_CHECKS.length = 0;
  await testDb.pool.end();
});

const photo = async (width = 2000, height = 1000) =>
  new File(
    [
      await sharp({ create: { width, height, channels: 3, background: "#c33" } })
        .jpeg()
        .toBuffer(),
    ],
    "foto.jpg",
    { type: "image/jpeg" },
  );

describe("biblioteca de medios: permisos", () => {
  it("sin sesión o sin el permiso no se sube ni se agrega nada", async () => {
    expect(await uploadMediaAction({ file: await photo() })).toMatchObject({ ok: false });
    await as("manager");
    expect(await uploadMediaAction({ file: await photo() })).toMatchObject({ ok: false });
    expect(await addVideoAction({ url: "https://youtu.be/dQw4w9WgXcQ" })).toMatchObject({
      ok: false,
    });
    expect(await db.select().from(mediaAssets)).toHaveLength(0);
    expect(storage.publicObjects.size).toBe(0);
  });

  it("con el módulo de la web apagado, ni el admin puede", async () => {
    await as("admin");
    modules = [];
    expect(await uploadMediaAction({ file: await photo() })).toMatchObject({ ok: false });
  });
});

describe("fotos", () => {
  it("sube una foto: queda en tres anchos, con sus medidas y quién la subió, sin la original", async () => {
    await as("admin");
    const result = await uploadMediaAction({
      file: await photo(),
      altText: " Chicos saltando ",
      tags: ["Cumples", "cumples", "verano"],
    });
    expect(result).toMatchObject({ ok: true });
    const [row] = await db.select().from(mediaAssets);
    expect(row.kind).toBe("image");
    expect(row.altText).toBe("Chicos saltando");
    expect(row.tags).toEqual(["Cumples", "verano"]);
    expect(row.variants!.map((v) => v.width)).toEqual([480, 960, 1600]);
    expect(row.width).toBe(1600);
    expect(row.height).toBe(800);
    expect(row.createdBy).toBe(session!.staffMemberId);
    for (const variant of row.variants!) {
      expect(storage.publicObjects.get(variant.key)?.contentType).toBe("image/webp");
      expect(variant.key).toMatch(/^media\/[0-9A-Z]{26}\/\d+\.webp$/);
    }
    expect(storage.publicObjects.size).toBe(3);

    const view = toMediaView(row, "https://media.fake.test");
    expect(view.thumbnailUrl).toBe(`https://media.fake.test/${row.variants![0].key}`);
    expect(view.fullUrl).toBe(`https://media.fake.test/${row.variants![2].key}`);
  });

  it("rechaza SVG, texto disfrazado y archivos vacíos sin guardar nada", async () => {
    await as("admin");
    const svg = new File(
      ['<svg xmlns="http://www.w3.org/2000/svg"><script>x</script></svg>'],
      "a.svg",
      {
        type: "image/svg+xml",
      },
    );
    expect(await uploadMediaAction({ file: svg })).toMatchObject({
      ok: false,
      code: "invalid_type",
    });
    expect(
      await uploadMediaAction({ file: new File(["hola"], "a.jpg", { type: "image/jpeg" }) }),
    ).toMatchObject({ ok: false });
    expect(
      await uploadMediaAction({ file: new File([], "a.jpg", { type: "image/jpeg" }) }),
    ).toMatchObject({
      ok: false,
    });
    expect(await db.select().from(mediaAssets)).toHaveLength(0);
    expect(storage.publicObjects.size).toBe(0);
  });

  it("edita la descripción y las etiquetas", async () => {
    await as("admin");
    const created = await uploadMediaAction({ file: await photo() });
    if (!created.ok) throw new Error(created.message);
    expect(
      await updateMediaAction({ id: created.data.id, altText: "Nueva", tags: ["a", "A", "b"] }),
    ).toMatchObject({ ok: true });
    const [row] = await db.select().from(mediaAssets);
    expect(row.altText).toBe("Nueva");
    expect(row.tags).toEqual(["a", "b"]);
    expect(await updateMediaAction({ id: newId(), altText: "x", tags: [] })).toMatchObject({
      ok: false,
      code: "not_found",
    });
    expect(
      await updateMediaAction({ id: created.data.id, altText: "x".repeat(301), tags: [] }),
    ).toMatchObject({ ok: false });
  });
});

describe("videos", () => {
  it("guarda solo el proveedor y el identificador", async () => {
    await as("admin");
    const result = await addVideoAction({
      url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=5",
      altText: "Recorrido",
    });
    expect(result).toMatchObject({ ok: true });
    const [row] = await db.select().from(mediaAssets);
    expect(row).toMatchObject({
      kind: "video_embed",
      externalProvider: "youtube",
      externalId: "dQw4w9WgXcQ",
      variants: null,
    });
    expect(JSON.stringify(row)).not.toContain("watch?v=");
  });

  it("rechaza lo que no es YouTube o Vimeo, o trae HTML", async () => {
    await as("admin");
    for (const url of [
      "https://evil.com/video.mp4",
      "http://youtu.be/dQw4w9WgXcQ",
      '<iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe>',
      "javascript:alert(1)",
    ]) {
      expect(await addVideoAction({ url })).toMatchObject({ ok: false });
    }
    expect(await db.select().from(mediaAssets)).toHaveLength(0);
  });
});

describe("borrar", () => {
  it("borra el medio y sus archivos", async () => {
    await as("admin");
    const created = await uploadMediaAction({ file: await photo() });
    if (!created.ok) throw new Error(created.message);
    expect(storage.publicObjects.size).toBe(3);
    expect(await deleteMediaAction({ id: created.data.id })).toMatchObject({ ok: true });
    expect(await db.select().from(mediaAssets)).toHaveLength(0);
    expect(storage.publicObjects.size).toBe(0);
    expect(await deleteMediaAction({ id: created.data.id })).toMatchObject({
      ok: false,
      code: "not_found",
    });
  });

  it("un medio en uso no se borra, y el mensaje dice dónde se usa", async () => {
    await as("admin");
    const created = await uploadMediaAction({ file: await photo() });
    if (!created.ok) throw new Error(created.message);
    MEDIA_USAGE_CHECKS.push(async (_, id) => (id === created.data.id ? ["Página Inicio"] : []));
    const result = await deleteMediaAction({ id: created.data.id });
    expect(result).toMatchObject({ ok: false, code: "in_use" });
    if (!result.ok) expect(result.message).toContain("Página Inicio");
    expect(await db.select().from(mediaAssets)).toHaveLength(1);
    expect(storage.publicObjects.size).toBe(3);
  });

  it("la biblioteca lista lo más nuevo primero", async () => {
    await as("admin");
    await addVideoAction({ url: "https://youtu.be/dQw4w9WgXcQ", altText: "Viejo" });
    await new Promise((resolve) => setTimeout(resolve, 5));
    await addVideoAction({ url: "https://vimeo.com/76979871", altText: "Nuevo" });
    expect((await listMedia(db)).map((item) => item.altText)).toEqual(["Nuevo", "Viejo"]);
  });
});
