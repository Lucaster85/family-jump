import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import { setCaptcha } from "../../src/core/captcha";
import { contactInquiries, roles, staffMembers } from "../../src/core/db/schema";
import { newId } from "../../src/core/ids";
import { FakeCaptchaProvider } from "../../src/core/providers/captcha";
import { clearSettingsCache, setSetting } from "../../src/core/settings";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import {
  deleteInquiryAction,
  markInquiryReadAction,
  submitInquiryAction,
} from "../../src/modules/web/actions/inquiry-actions";
import { listInquiries } from "../../src/modules/web/inquiries";
import { buildInquiryForm } from "../../src/modules/web/inquiry";
import { createTestDb, truncateAll } from "../helpers/db";

const testDb = createTestDb();
const { db } = testDb;
let session: StaffSession | null = null;
let modules: string[] = [];
let captcha = new FakeCaptchaProvider();
let ip = "190.1.1.1";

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
  await setSetting("platform.captcha", { turnstileSiteKey: "clave-publica" }, "test", db);
  clearSettingsCache();
  captcha = new FakeCaptchaProvider();
  setCaptcha(captcha);
  session = null;
  ip = `190.1.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
  setActionRuntime({
    getDb: () => db,
    getStaffSession: async () => session,
    getCustomerSession: async () => null,
    getAuthContext: (s): AuthContext => ({
      session: s,
      getPermissions: (id) => getEffectivePermissions(db, id),
      isModuleEnabled: async (key) => modules.includes(key),
    }),
    getClientIp: async () => ip,
  });
});
afterAll(async () => {
  setActionRuntime();
  setCaptcha();
  await testDb.pool.end();
});

const valid = {
  name: "Ana Pérez",
  email: "ana@ejemplo.com",
  phone: "",
  message: "¿Tienen cumpleaños los domingos?",
  website: "",
  captchaToken: "ok-token",
};

describe("formulario de consulta (público)", () => {
  it("guarda la consulta con los datos que dejó la persona, sin guardar su IP", async () => {
    expect(await submitInquiryAction(valid)).toMatchObject({ ok: true });
    const [row] = await db.select().from(contactInquiries);
    expect(row).toMatchObject({
      name: "Ana Pérez",
      email: "ana@ejemplo.com",
      phone: null,
      readAt: null,
    });
    expect(row.message).toBe("¿Tienen cumpleaños los domingos?");
    expect(JSON.stringify(row)).not.toContain(ip);
    // El proveedor recibió la respuesta del widget y la IP, para que lo valide el servidor.
    expect(captcha.calls).toEqual([{ token: "ok-token", clientIp: ip }]);
  });

  it("con teléfono y sin email también sirve; sin ninguno de los dos, no", async () => {
    expect(await submitInquiryAction({ ...valid, email: "", phone: "11 5555-0000" })).toMatchObject(
      { ok: true },
    );
    expect(await submitInquiryAction({ ...valid, email: "", phone: "" })).toMatchObject({
      ok: false,
    });
    expect(await db.select().from(contactInquiries)).toHaveLength(1);
  });

  it("valida los datos: nombre, email, teléfono y largo del mensaje", async () => {
    for (const bad of [
      { name: "" },
      { name: "x".repeat(121) },
      { email: "no-es-email" },
      { email: "", phone: "123" },
      { message: "hola" },
      { message: "x".repeat(1001) },
    ]) {
      expect(await submitInquiryAction({ ...valid, ...bad }), JSON.stringify(bad)).toMatchObject({
        ok: false,
      });
    }
    expect(await db.select().from(contactInquiries)).toHaveLength(0);
  });

  it("sin pasar la protección (token malo o vacío) no se guarda nada", async () => {
    expect(await submitInquiryAction({ ...valid, captchaToken: "falso" })).toMatchObject({
      ok: false,
      code: "captcha_failed",
    });
    expect(await submitInquiryAction({ ...valid, captchaToken: "" })).toMatchObject({ ok: false });
    expect(await db.select().from(contactInquiries)).toHaveLength(0);
  });

  it("el campo trampa completo parece que anduvo, pero no guarda nada ni consulta a Cloudflare", async () => {
    expect(await submitInquiryAction({ ...valid, website: "http://spam.com" })).toMatchObject({
      ok: true,
    });
    expect(await db.select().from(contactInquiries)).toHaveLength(0);
    expect(captcha.calls).toHaveLength(0);
  });

  it("tiene límite de consultas por IP (5 por hora) y otra IP no se ve afectada", async () => {
    for (let n = 0; n < 5; n++)
      expect(await submitInquiryAction(valid)).toMatchObject({ ok: true });
    expect(await submitInquiryAction(valid)).toMatchObject({ ok: false, code: "rate_limited" });
    ip = "181.9.9.9";
    expect(await submitInquiryAction(valid)).toMatchObject({ ok: true });
    expect(await db.select().from(contactInquiries)).toHaveLength(6);
  });

  it("no existe sin el módulo de la web, sin clave pública o sin clave secreta", async () => {
    modules = [];
    await setSetting("platform.modules", [], "test", db);
    clearSettingsCache();
    expect(await submitInquiryAction(valid)).toMatchObject({ ok: false, code: "unavailable" });

    modules = ["cms"];
    await setSetting("platform.modules", ["cms"], "test", db);
    await setSetting("platform.captcha", { turnstileSiteKey: "" }, "test", db);
    clearSettingsCache();
    expect(await submitInquiryAction(valid)).toMatchObject({ ok: false, code: "unavailable" });

    await setSetting("platform.captcha", { turnstileSiteKey: "clave-publica" }, "test", db);
    clearSettingsCache();
    setCaptcha(); // vuelve al real: en las pruebas no hay TURNSTILE_SECRET_KEY
    expect(await submitInquiryAction(valid)).toMatchObject({ ok: false, code: "unavailable" });
    expect(await db.select().from(contactInquiries)).toHaveLength(0);
  });

  it("el formulario solo se arma si están las dos claves", async () => {
    expect(await buildInquiryForm()).not.toBeNull();
    await setSetting("platform.captcha", { turnstileSiteKey: "" }, "test", db);
    clearSettingsCache();
    expect(await buildInquiryForm()).toBeNull();
    await setSetting("platform.captcha", { turnstileSiteKey: "clave-publica" }, "test", db);
    clearSettingsCache();
    setCaptcha();
    expect(await buildInquiryForm()).toBeNull();
  });
});

describe("bandeja de consultas (personal)", () => {
  async function seed() {
    await submitInquiryAction(valid);
    const [row] = await db.select().from(contactInquiries);
    return row.id;
  }

  it("solo la ve y la modifica quien tiene el permiso de la web", async () => {
    const id = await seed();
    expect(await markInquiryReadAction({ id, read: true })).toMatchObject({ ok: false });
    expect(await deleteInquiryAction({ id })).toMatchObject({ ok: false });
    await as("manager");
    expect(await markInquiryReadAction({ id, read: true })).toMatchObject({ ok: false });
    expect(await deleteInquiryAction({ id })).toMatchObject({ ok: false });
    expect(await db.select().from(contactInquiries)).toHaveLength(1);
  });

  it("se marca como leída, como nueva y se borra de verdad", async () => {
    const id = await seed();
    await as("admin");
    expect(await markInquiryReadAction({ id, read: true })).toMatchObject({ ok: true });
    expect((await listInquiries(db))[0].read).toBe(true);
    expect(await markInquiryReadAction({ id, read: false })).toMatchObject({ ok: true });
    expect((await listInquiries(db))[0].read).toBe(false);
    expect(await deleteInquiryAction({ id })).toMatchObject({ ok: true });
    expect(await db.select().from(contactInquiries)).toHaveLength(0);
    expect(await deleteInquiryAction({ id })).toMatchObject({ ok: false, code: "not_found" });
  });

  it("lista las más nuevas primero", async () => {
    await submitInquiryAction({ ...valid, name: "Primera" });
    await new Promise((resolve) => setTimeout(resolve, 5));
    await submitInquiryAction({ ...valid, name: "Segunda" });
    expect((await listInquiries(db)).map((i) => i.name)).toEqual(["Segunda", "Primera"]);
  });
});
