import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import { faqItems, faqSections, roles, staffMembers } from "../../src/core/db/schema";
import { newId } from "../../src/core/ids";
import { clearSettingsCache, setSetting } from "../../src/core/settings";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import {
  createFaqItemAction,
  createFaqSectionAction,
  deleteFaqItemAction,
  deleteFaqSectionAction,
  moveFaqItemAction,
  moveFaqSectionAction,
  renameFaqSectionAction,
  setFaqItemVisibleAction,
  setFaqSectionVisibleAction,
  updateFaqItemAction,
} from "../../src/modules/web/actions/faq-actions";
import { loadAdminFaq, loadPublicFaq } from "../../src/modules/web/faq";
import { createTestDb, truncateAll } from "../helpers/db";

const testDb = createTestDb();
const { db } = testDb;
let session: StaffSession | null = null;
let modules: string[] = [];

async function staffOf(roleKey: string) {
  const id = newId();
  const [role] = await db.select({ id: roles.id }).from(roles).where(eq(roles.key, roleKey));
  await db
    .insert(staffMembers)
    .values({ id, firstName: roleKey, lastName: "Prueba", roleId: role.id });
  return id;
}
const as = async (roleKey: string) => {
  session = {
    staffMemberId: await staffOf(roleKey),
    userId: newId(),
    isSuperadmin: false,
    method: "password",
    locationIds: [],
  };
};
const turnOn = async (list: string[]) => {
  modules = list;
  await setSetting("platform.modules", list as never, "test", db);
  clearSettingsCache();
};

beforeEach(async () => {
  await truncateAll(testDb);
  await applyPermissionDefaults(db);
  clearSettingsCache();
  modules = ["cms"];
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

const SQL_QUESTION = "¿Puedo llevar torta?";

describe("preguntas frecuentes: permisos y módulo", () => {
  it("sin sesión, o sin el permiso, no se puede tocar nada", async () => {
    expect(await createFaqSectionAction({ name: "Cumples" })).toMatchObject({ ok: false });
    await as("manager"); // el encargado no tiene faq.manage por defecto
    expect(await createFaqSectionAction({ name: "Cumples" })).toMatchObject({ ok: false });
    expect(await db.select().from(faqSections)).toHaveLength(0);
  });

  it("con el módulo de la web apagado, ni el admin puede", async () => {
    await as("admin");
    await turnOn([]);
    expect(await createFaqSectionAction({ name: "Cumples" })).toMatchObject({ ok: false });
    await turnOn(["cms"]);
    expect(await createFaqSectionAction({ name: "Cumples" })).toMatchObject({ ok: true });
  });

  it("el rol admin lo recibe por defecto", async () => {
    await as("admin");
    expect(await createFaqSectionAction({ name: "Cumples" })).toMatchObject({ ok: true });
  });
});

describe("preguntas frecuentes del local", () => {
  async function section(name = "Cumpleaños") {
    const result = await createFaqSectionAction({ name });
    if (!result.ok) throw new Error(result.message);
    return result.data.id;
  }
  async function item(sectionId: string, question = SQL_QUESTION, answer = "Sí, **podés**.") {
    const result = await createFaqItemAction({ sectionId, question, answer });
    if (!result.ok) throw new Error(result.message);
    return result.data.id;
  }

  it("crea secciones y preguntas, que quedan al final y con quién las creó", async () => {
    await as("admin");
    const s1 = await section("A");
    const s2 = await section("B");
    const i1 = await item(s1, "Uno");
    const i2 = await item(s1, "Dos");
    const sections = await db.select().from(faqSections).orderBy(faqSections.sortOrder);
    expect(sections.map((s) => s.name)).toEqual(["A", "B"]);
    expect(s2).not.toBe(s1);
    const [one] = await db.select().from(faqItems).where(eq(faqItems.id, i1));
    const [two] = await db.select().from(faqItems).where(eq(faqItems.id, i2));
    expect(two.sortOrder).toBeGreaterThan(one.sortOrder);
    expect(one.createdBy).toBe(session!.staffMemberId);
  });

  it("rechaza una respuesta con un link peligroso, vacía o demasiado larga", async () => {
    await as("admin");
    const s = await section();
    for (const answer of [
      "[clic](javascript:alert(1))",
      "[x](data:text/html;base64,AAAA)",
      "   ",
      "a".repeat(4001),
    ]) {
      expect(await createFaqItemAction({ sectionId: s, question: "Q", answer })).toMatchObject({
        ok: false,
      });
    }
    expect(await createFaqItemAction({ sectionId: s, question: "", answer: "ok" })).toMatchObject({
      ok: false,
    });
    expect(await db.select().from(faqItems)).toHaveLength(0);
  });

  it("edita y borra las suyas; una sección con preguntas no se borra", async () => {
    await as("admin");
    const s = await section();
    const i = await item(s);
    expect(
      await updateFaqItemAction({ id: i, question: "Nueva", answer: "Texto nuevo" }),
    ).toMatchObject({ ok: true });
    const [row] = await db.select().from(faqItems).where(eq(faqItems.id, i));
    expect(row.question).toBe("Nueva");
    expect(await deleteFaqSectionAction({ id: s })).toMatchObject({ ok: false, code: "not_empty" });
    expect(await deleteFaqItemAction({ id: i })).toMatchObject({ ok: true });
    expect(await deleteFaqSectionAction({ id: s })).toMatchObject({ ok: true });
    expect(await deleteFaqItemAction({ id: i })).toMatchObject({ ok: false, code: "not_found" });
  });

  it("sube y baja preguntas y secciones sin dejar empates ni huecos", async () => {
    await as("admin");
    const s = await section("A");
    const a = await item(s, "A");
    const b = await item(s, "B");
    const c = await item(s, "C");
    expect(await moveFaqItemAction({ id: c, direction: "up" })).toMatchObject({ ok: true });
    expect(await moveFaqItemAction({ id: a, direction: "up" })).toMatchObject({ ok: true }); // en el borde: no hace nada
    const rows = await db.select().from(faqItems).orderBy(faqItems.sortOrder);
    expect(rows.map((r) => r.question)).toEqual(["A", "C", "B"]);
    expect(rows.map((r) => r.sortOrder)).toEqual([0, 1, 2]);
    expect(b).toBeDefined();

    const s2 = await section("B");
    await moveFaqSectionAction({ id: s2, direction: "up" });
    const sections = await db.select().from(faqSections).orderBy(faqSections.sortOrder);
    expect(sections.map((x) => x.name)).toEqual(["B", "A"]);
  });
});

describe("preguntas frecuentes del sistema", () => {
  it("la pantalla de edición crea las filas de lo nuevo, una sola vez y sin duplicar", async () => {
    await as("admin");
    const first = await loadAdminFaq(db);
    const second = await loadAdminFaq(db);
    expect(first.map((s) => s.systemKey)).toEqual(second.map((s) => s.systemKey));
    const sections = await db.select().from(faqSections);
    expect(sections.filter((s) => s.systemKey === "account")).toHaveLength(1);
    const items = await db.select().from(faqItems);
    expect(new Set(items.map((i) => i.systemKey)).size).toBe(items.length);
    expect(items.length).toBeGreaterThan(0);
  });

  it("las nuestras no se editan ni se borran, pero sí se ocultan y se ordenan", async () => {
    await as("admin");
    const [account] = await loadAdminFaq(db);
    const entry = account.entries[0];
    expect(entry.source).toBe("system");
    expect(await updateFaqItemAction({ id: entry.id, question: "X", answer: "Y" })).toMatchObject({
      ok: false,
      code: "system_item",
    });
    expect(await deleteFaqItemAction({ id: entry.id })).toMatchObject({
      ok: false,
      code: "system_item",
    });
    expect(await deleteFaqSectionAction({ id: account.id })).toMatchObject({
      ok: false,
      code: "system_section",
    });
    expect(await setFaqItemVisibleAction({ id: entry.id, visible: false })).toMatchObject({
      ok: true,
    });
    expect(await renameFaqSectionAction({ id: account.id, name: "Mi cuenta" })).toMatchObject({
      ok: true,
    });
    const publicView = await loadPublicFaq(db);
    expect(publicView[0].name).toBe("Mi cuenta");
    expect(publicView[0].entries.map((e) => e.systemKey)).not.toContain(entry.systemKey);
  });

  it("el público ve lo visible, mezclado como lo ordenó el local, sin escribir nada en la base", async () => {
    await as("admin");
    const [account] = await loadAdminFaq(db);
    const created = await createFaqItemAction({
      sectionId: account.id,
      question: SQL_QUESTION,
      answer: "Sí.",
    });
    if (!created.ok) throw new Error(created.message);
    // La del local sube hasta el primer lugar, por encima de las del sistema.
    for (let i = 0; i < account.entries.length; i++)
      await moveFaqItemAction({ id: created.data.id, direction: "up" });
    const before = await db.select().from(faqItems);
    const view = await loadPublicFaq(db);
    expect(view[0].entries[0].question).toBe(SQL_QUESTION);
    expect(view[0].entries[0].source).toBe("local");
    expect(await db.select().from(faqItems)).toHaveLength(before.length);

    // Ocultar la sección la saca del público, pero sigue en el administrador.
    await setFaqSectionVisibleAction({ id: account.id, visible: false });
    // (Desde la etapa 3 hay otra sección nuestra, "Precios y promociones": se mira que esta ya no esté.)
    expect((await loadPublicFaq(db)).map((section) => section.id)).not.toContain(account.id);
    expect((await loadAdminFaq(db))[0].entries.length).toBeGreaterThan(0);
  });

  it("el texto de las nuestras completa la configuración (largo mínimo de contraseña)", async () => {
    await as("admin");
    // Sin servicio de email en producción la pregunta de "crear usuario" no se ofrece; en pruebas sí.
    const view = await loadPublicFaq(db);
    const create = view.flatMap((s) => s.entries).find((e) => e.systemKey === "account.create");
    expect(create?.answer).toContain("al menos 10 caracteres");
    expect(create?.answer).not.toContain("{{");
  });
});
