import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  authorize,
  AuthorizationError,
  type AuthContext,
  type StaffSession,
} from "../../src/core/auth/authorize";
import { buildMenu } from "../../src/core/auth/menu";
import {
  navigationItems,
  pages,
  roles,
  rolePermissions,
  staffMembers,
} from "../../src/core/db/schema";
import { newId } from "../../src/core/ids";
import { clearSettingsCache, setSetting } from "../../src/core/settings";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import { loadNavigation } from "../../src/core/web/navigation-store";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import {
  deleteNavItemAction,
  moveNavItemAction,
  resetNavigationAction,
  saveNavItemAction,
  seedNavigationAction,
  setNavItemVisibleAction,
} from "../../src/modules/web/actions/navigation-actions";
import {
  createPageAction,
  deletePageAction,
  publishPageAction,
  unpublishPageAction,
} from "../../src/modules/web/actions/page-actions";
import { getPublicSite } from "../../src/modules/web/public-site";
import { createBlock } from "../../src/core/web";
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
  return id;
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
  await testDb.pool.end();
});

const add = async (label: string, url: string, location: "header" | "footer" = "header") => {
  const result = await saveNavItemAction({
    item: { location, label, kind: "url", pageId: null, url },
  });
  if (!result.ok) throw new Error(result.message);
  return result.data.id;
};
const labels = async (location: "header" | "footer") =>
  ((await loadNavigation(db, location)) ?? []).map((item) => item.label);

describe("rol «Editor de contenidos»", () => {
  it("recibe por defecto los permisos de la web y nada más", async () => {
    const id = await as("content_editor");
    const permissions = [...(await getEffectivePermissions(db, id)).keys()].sort();
    expect(permissions).toEqual(["faq.manage", "media.manage", "web.manage"]);
  });

  it("puede editar la web pero no administrar personal, roles ni configuración", async () => {
    await as("content_editor");
    const ctx: AuthContext = {
      session,
      getPermissions: (id) => getEffectivePermissions(db, id),
      isModuleEnabled: async (key) => modules.includes(key),
    };
    for (const permission of ["web.manage", "media.manage", "faq.manage"] as const)
      expect((await authorize(ctx, permission)).staffMemberId).toBe(session!.staffMemberId);
    for (const permission of [
      "staff.manage",
      "settings.manage",
      "devices.manage",
      "audit.view",
    ] as const)
      await expect(authorize(ctx, permission)).rejects.toBeInstanceOf(AuthorizationError);
  });

  it("su menú es solo el grupo Web, su perfil y la ayuda", async () => {
    const id = await as("content_editor");
    const permissions = await getEffectivePermissions(db, id);
    const labels = buildMenu({
      isSuperadmin: false,
      permissions,
      method: "password",
      modules: ["cms"],
    }).map((e) => e.label);
    expect(labels).toEqual([
      "Menú de la web",
      "Páginas",
      "Banners",
      "Medios",
      "Preguntas frecuentes",
      "Consultas",
      "Mi perfil",
      "Ayuda",
    ]);
  });

  it("un editor de contenidos puede crear una entrada del menú; recepción no", async () => {
    await as("content_editor");
    await add("Cumples", "/cumples");
    expect(await labels("header")).toEqual(["Cumples"]);
    await as("reception");
    expect(
      await saveNavItemAction({
        item: { location: "header", label: "X", kind: "url", pageId: null, url: "/x" },
      }),
    ).toMatchObject({ ok: false });
  });

  it("el rol tiene los permisos aunque el cliente los saque y vuelva a correr los datos iniciales (se asignan una sola vez)", async () => {
    const [role] = await db
      .select({ id: roles.id })
      .from(roles)
      .where(eq(roles.key, "content_editor"));
    await db.delete(rolePermissions).where(eq(rolePermissions.roleId, role.id));
    expect(await applyPermissionDefaults(db)).toEqual([]);
    expect(
      await db.select().from(rolePermissions).where(eq(rolePermissions.roleId, role.id)),
    ).toHaveLength(0);
  });
});

describe("menú editable: permisos y módulo", () => {
  it("sin sesión, sin permiso o con el módulo apagado no se puede tocar", async () => {
    expect(
      await saveNavItemAction({
        item: { location: "header", label: "X", kind: "url", pageId: null, url: "/x" },
      }),
    ).toMatchObject({ ok: false });
    await as("admin");
    const id = await add("Cumples", "/cumples");
    await turnOn([]);
    expect(await deleteNavItemAction({ id })).toMatchObject({ ok: false });
    expect(await seedNavigationAction({ location: "footer" })).toMatchObject({ ok: false });
    await turnOn(["cms"]);
    expect(await db.select().from(navigationItems)).toHaveLength(1);
  });
});

describe("menú editable: entradas", () => {
  it("crea entradas que quedan al final, en orden, con quién las creó", async () => {
    await as("admin");
    await add("Uno", "/uno");
    await add("Dos", "/dos");
    await add("Del pie", "/pie", "footer");
    expect(await labels("header")).toEqual(["Uno", "Dos"]);
    expect(await labels("footer")).toEqual(["Del pie"]);
    const [row] = await db.select().from(navigationItems).where(eq(navigationItems.label, "Uno"));
    expect(row.createdBy).toBe(session!.staffMemberId);
  });

  it("rechaza direcciones peligrosas, textos largos, una página que no existe y pasarse de 8", async () => {
    await as("admin");
    for (const url of ["javascript:alert(1)", "//otro.sitio", "http://x.com", "cumples"])
      expect(
        await saveNavItemAction({
          item: { location: "header", label: "X", kind: "url", pageId: null, url },
        }),
        url,
      ).toMatchObject({ ok: false });
    expect(
      await saveNavItemAction({
        item: { location: "header", label: "x".repeat(41), kind: "url", pageId: null, url: "/x" },
      }),
    ).toMatchObject({ ok: false });
    expect(
      await saveNavItemAction({
        item: { location: "header", label: "X", kind: "page", pageId: newId(), url: "" },
      }),
    ).toMatchObject({ ok: false, code: "page_missing" });
    for (let n = 0; n < 8; n++) await add(`E${n}`, `/e${n}`);
    expect(
      await saveNavItemAction({
        item: { location: "header", label: "Una más", kind: "url", pageId: null, url: "/x" },
      }),
    ).toMatchObject({ ok: false, code: "too_many" });
    // Otra ubicación tiene su propio cupo.
    await add("Pie", "/pie", "footer");
  });

  it("sube y baja entradas sin dejar empates, y oculta", async () => {
    await as("admin");
    const a = await add("A", "/a");
    const b = await add("B", "/b");
    const c = await add("C", "/c");
    expect(await moveNavItemAction({ id: c, direction: "up" })).toMatchObject({ ok: true });
    expect(await moveNavItemAction({ id: a, direction: "up" })).toMatchObject({ ok: true }); // en el borde: no hace nada
    expect(await labels("header")).toEqual(["A", "C", "B"]);
    expect(await setNavItemVisibleAction({ id: b, visible: false })).toMatchObject({ ok: true });
    expect(await labels("header")).toEqual(["A", "C"]);
  });

  it("edita una entrada; una que no existe da error; borrar la saca", async () => {
    await as("admin");
    const id = await add("Vieja", "/vieja");
    expect(
      await saveNavItemAction({
        id,
        item: { location: "header", label: "Nueva", kind: "url", pageId: null, url: "/nueva" },
      }),
    ).toMatchObject({ ok: true });
    expect(await loadNavigation(db, "header")).toEqual([{ label: "Nueva", href: "/nueva" }]);
    expect(
      await saveNavItemAction({
        id: newId(),
        item: { location: "header", label: "X", kind: "url", pageId: null, url: "/x" },
      }),
    ).toMatchObject({ ok: false, code: "not_found" });
    expect(await deleteNavItemAction({ id })).toMatchObject({ ok: true });
    expect(await deleteNavItemAction({ id })).toMatchObject({ ok: false, code: "not_found" });
  });
});

describe("menú editable: páginas", () => {
  async function publishedPage(title: string, slug: string) {
    const created = await createPageAction({ title, slug });
    if (!created.ok) throw new Error(created.message);
    const published = await publishPageAction({
      id: created.data.id,
      blocks: [{ ...createBlock("text"), data: { heading: "", body: "Hola" } }],
    });
    if (!published.ok) throw new Error(published.message);
    return created.data.id;
  }

  it("una entrada a una página publicada lleva a su dirección; sin publicar no se muestra; al publicar vuelve sola", async () => {
    await as("admin");
    const pageId = await publishedPage("Cumpleaños", "cumpleanos");
    expect(
      await saveNavItemAction({
        item: { location: "header", label: "Cumples", kind: "page", pageId, url: "" },
      }),
    ).toMatchObject({ ok: true });
    expect(await loadNavigation(db, "header")).toEqual([{ label: "Cumples", href: "/cumpleanos" }]);
    await unpublishPageAction({ id: pageId });
    expect(await loadNavigation(db, "header")).toEqual([]); // hay entradas, pero ninguna se puede mostrar
    await publishPageAction({
      id: pageId,
      blocks: [{ ...createBlock("text"), data: { heading: "", body: "Hola" } }],
    });
    expect(await loadNavigation(db, "header")).toEqual([{ label: "Cumples", href: "/cumpleanos" }]);
  });

  it("borrar la página borra sus entradas del menú", async () => {
    await as("admin");
    const pageId = await publishedPage("Cumpleaños", "cumpleanos");
    await saveNavItemAction({
      item: { location: "header", label: "Cumples", kind: "page", pageId, url: "" },
    });
    await add("Otra", "/otra");
    expect(await deletePageAction({ id: pageId })).toMatchObject({ ok: true });
    expect(await labels("header")).toEqual(["Otra"]);
    expect(await db.select().from(pages)).toHaveLength(0);
  });

  it("la página de inicio lleva a /", async () => {
    await as("admin");
    const pageId = await publishedPage("Inicio", "inicio");
    await db.update(pages).set({ isHome: true }).where(eq(pages.id, pageId));
    await saveNavItemAction({
      item: { location: "header", label: "Home", kind: "page", pageId, url: "" },
    });
    expect(await loadNavigation(db, "header")).toEqual([{ label: "Home", href: "/" }]);
  });
});

describe("menú automático y menú propio", () => {
  it("sin entradas, la web usa el automático; con entradas, manda el del local; al volver, vuelve el automático", async () => {
    await as("admin");
    let site = await getPublicSite();
    expect(site.menu.map((item) => item.label)).toEqual([
      "Inicio",
      "Preguntas frecuentes",
      "Contacto",
    ]);
    expect(site.footer.links).toEqual([]);

    await add("Cumples", "/cumples");
    await add("Cómo llegar", "/como-llegar", "footer");
    site = await getPublicSite();
    expect(site.menu).toEqual([{ label: "Cumples", href: "/cumples" }]);
    expect(site.footer.links).toEqual([{ label: "Cómo llegar", href: "/como-llegar" }]);

    expect(await resetNavigationAction({ location: "header" })).toMatchObject({ ok: true });
    site = await getPublicSite();
    expect(site.menu.map((item) => item.label)).toEqual([
      "Inicio",
      "Preguntas frecuentes",
      "Contacto",
    ]);
    expect(site.footer.links).toHaveLength(1); // el pie no se tocó
  });

  it("«Empezar con el menú automático» carga las entradas actuales para editarlas, y solo si el menú está vacío", async () => {
    await as("admin");
    expect(await seedNavigationAction({ location: "header" })).toMatchObject({ ok: true });
    expect(await labels("header")).toEqual(["Inicio", "Preguntas frecuentes", "Contacto"]);
    expect(await seedNavigationAction({ location: "header" })).toMatchObject({
      ok: false,
      code: "not_empty",
    });
  });

  it("con el módulo de la web apagado, la web ignora el menú propio", async () => {
    await as("admin");
    await add("Cumples", "/cumples");
    await turnOn([]);
    const site = await getPublicSite();
    expect(site.menu.map((item) => item.label)).toEqual(["Inicio", "Contacto"]);
    expect(site.footer.links).toEqual([]);
  });
});
