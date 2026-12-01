import sharp from "sharp";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import { auditLog, roles, settings, staffMembers } from "../../src/core/db/schema";
import { getSetting, clearSettingsCache } from "../../src/core/settings";
import { FakeStorageProvider } from "../../src/core/providers/storage";
import { setStorage } from "../../src/core/storage";
import { newId } from "../../src/core/ids";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import {
  saveBrandColorsAction,
  saveContactAction,
  saveIdentityAction,
  savePlatformAction,
  saveSecurityAction,
  saveSocialAction,
  saveWebAction,
  uploadLogoAction,
} from "../../src/modules/settings/actions/settings-actions";
import { createTestDb, truncateAll } from "../helpers/db";

const testDb = createTestDb();
const { db } = testDb;
let session: StaffSession | null = null;
let storage = new FakeStorageProvider();

async function staffOf(roleKey: string) {
  const id = newId();
  const [role] = await db.select({ id: roles.id }).from(roles).where(eq(roles.key, roleKey));
  await db
    .insert(staffMembers)
    .values({ id, firstName: roleKey, lastName: "Prueba", roleId: role.id });
  return id;
}

beforeEach(async () => {
  await truncateAll(testDb);
  await applyPermissionDefaults(db);
  clearSettingsCache();
  storage = new FakeStorageProvider();
  setStorage(storage);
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
afterAll(async () => {
  setActionRuntime();
  setStorage();
  await testDb.pool.end();
});

const asAdmin = async () => {
  session = {
    staffMemberId: await staffOf("admin"),
    userId: newId(),
    isSuperadmin: false,
    method: "password",
    locationIds: [],
  };
};
const asSuperadmin = () => {
  session = {
    staffMemberId: null,
    userId: newId(),
    isSuperadmin: true,
    method: "password",
    locationIds: [],
  };
};

const SECURITY = {
  pinMinLength: 4,
  pinMaxLength: 6,
  pinMaxFailedAttempts: 5,
  pinLockMinutes: 15,
  stationMaxFailedAttempts: 15,
  stationWindowMinutes: 15,
  stationLockMinutes: 15,
  operatorIdleMinutes: 5,
  sessionHours: 12,
  sessionIdleMinutes: 30,
  passwordMinLength: 10,
};

describe("configuración del negocio", () => {
  it("cambiar el color primario se ve en el pedido siguiente, sin reconstruir ni reiniciar, y queda auditado con antes y después", async () => {
    await asAdmin();
    expect((await getSetting("business.brand")).primary).toBe("#1e40af");
    expect(await saveBrandColorsAction({ primary: "#e11d48", secondary: "#0ea5e9" })).toMatchObject(
      { ok: true },
    );
    // Mismo proceso, mismo caché: el cambio se ve de inmediato.
    expect(await getSetting("business.brand")).toMatchObject({
      primary: "#e11d48",
      secondary: "#0ea5e9",
    });
    const [entry] = await db.select().from(auditLog).where(eq(auditLog.action, "settings.changed"));
    expect(entry.before).toMatchObject({ key: "business.brand", value: { primary: "#1e40af" } });
    expect(entry.after).toMatchObject({ key: "business.brand", value: { primary: "#e11d48" } });
    expect(entry.actorStaffMemberId).toBe(session!.staffMemberId);
    const [row] = await db.select().from(settings).where(eq(settings.key, "brand"));
    expect(row.updatedBy).toBe(session!.staffMemberId);
  });

  it("guarda el nombre, el contacto y las redes", async () => {
    await asAdmin();
    expect(await saveIdentityAction({ name: "Salto Alto" })).toMatchObject({ ok: true });
    expect(
      await saveContactAction({
        phone: "11 5555-0000",
        whatsapp: "",
        email: "hola@ejemplo.com",
        address: "Calle 1",
      }),
    ).toMatchObject({ ok: true });
    expect(
      await saveSocialAction({ instagram: "@saltoalto", facebook: "", tiktok: "" }),
    ).toMatchObject({ ok: true });
    expect(await getSetting("business.identity")).toEqual({ name: "Salto Alto" });
    expect(await getSetting("business.contact")).toMatchObject({ email: "hola@ejemplo.com" });
    expect(await getSetting("business.social")).toMatchObject({ instagram: "@saltoalto" });
    expect(await db.select().from(auditLog)).toHaveLength(3);
  });

  it("guarda los ajustes de la web pública y rechaza destinos peligrosos", async () => {
    await asAdmin();
    expect(await getSetting("business.web")).toEqual({
      bookingUrl: "",
      whatsappFloating: true,
      footerNote: "",
    });
    expect(
      await saveWebAction({ bookingUrl: "/reservar", whatsappFloating: false, footerNote: "Hola" }),
    ).toMatchObject({ ok: true });
    expect(await getSetting("business.web")).toEqual({
      bookingUrl: "/reservar",
      whatsappFloating: false,
      footerNote: "Hola",
    });
    for (const bad of ["javascript:alert(1)", "//otro.sitio", "http://sin-https.com", "reservar"]) {
      expect(
        await saveWebAction({ bookingUrl: bad, whatsappFloating: true, footerNote: "" }),
      ).toMatchObject({ ok: false, code: "invalid_setting" });
    }
    expect((await getSetting("business.web")).bookingUrl).toBe("/reservar");
  });

  it("la web pública necesita el permiso de configuración", async () => {
    session = null;
    expect(
      await saveWebAction({ bookingUrl: "", whatsappFloating: true, footerNote: "" }),
    ).toMatchObject({ ok: false });
  });

  it("rechaza valores que no cumplen el esquema y no deja nada guardado ni auditado", async () => {
    await asAdmin();
    expect(await saveBrandColorsAction({ primary: "rojo", secondary: "#0ea5e9" })).toMatchObject({
      ok: false,
      code: "invalid_setting",
    });
    expect(
      await saveBrandColorsAction({ primary: "red;}body{display:none", secondary: "#0ea5e9" }),
    ).toMatchObject({ ok: false });
    expect(
      await saveContactAction({ phone: "", whatsapp: "", email: "no-es-un-email", address: "" }),
    ).toMatchObject({ ok: false, code: "invalid_setting" });
    expect(await saveIdentityAction({ name: "" })).toMatchObject({
      ok: false,
      code: "invalid_input",
    });
    expect(await db.select().from(settings)).toHaveLength(0);
    expect(await db.select().from(auditLog)).toHaveLength(0);
  });

  it("la seguridad se valida: el mínimo del PIN no puede superar al máximo ni salirse de rango", async () => {
    await asAdmin();
    expect(
      await saveSecurityAction({ ...SECURITY, pinMinLength: 7, pinMaxLength: 5 }),
    ).toMatchObject({ ok: false, code: "invalid_setting" });
    expect(await saveSecurityAction({ ...SECURITY, passwordMinLength: 3 })).toMatchObject({
      ok: false,
    });
    expect(
      await saveSecurityAction({ ...SECURITY, pinMaxLength: 8, sessionHours: 8 }),
    ).toMatchObject({ ok: true });
    expect(await getSetting("business.security")).toMatchObject({
      pinMaxLength: 8,
      sessionHours: 8,
    });
  });

  it("sin el permiso de configuración no se puede nada", async () => {
    session = {
      staffMemberId: await staffOf("reception"),
      userId: null,
      isSuperadmin: false,
      method: "password",
      locationIds: [],
    };
    for (const result of [
      await saveIdentityAction({ name: "X" }),
      await saveBrandColorsAction({ primary: "#111111", secondary: "#222222" }),
      await saveSecurityAction(SECURITY),
      await savePlatformAction({ modules: [], theme: "default" }),
    ]) {
      expect(result).toMatchObject({ ok: false, code: "unauthorized" });
    }
    expect(await db.select().from(settings)).toHaveLength(0);
  });
});

describe("logo", () => {
  const png = () =>
    sharp({ create: { width: 800, height: 600, channels: 3, background: "#c84" } })
      .png()
      .toBuffer();

  it("sube el logo al espacio público, lo guarda en la marca y conserva los colores", async () => {
    await asAdmin();
    await saveBrandColorsAction({ primary: "#e11d48", secondary: "#0ea5e9" });
    const result = await uploadLogoAction({
      file: new File([new Uint8Array(await png())], "logo.png", { type: "image/png" }),
    });
    expect(result.ok).toBe(true);
    const brand = await getSetting("business.brand");
    expect(brand.logoKey).toMatch(
      /^media\/[0-9A-Z]{26}\/800\.webp$|^media\/[0-9A-Z]{26}\/960\.webp$/,
    );
    expect(brand).toMatchObject({ primary: "#e11d48", secondary: "#0ea5e9" });
    expect(storage.publicObjects.has(brand.logoKey!)).toBe(true);
  });

  it("rechaza lo que no es una imagen válida (SVG, texto) sin tocar la marca", async () => {
    await asAdmin();
    const svg = new File(
      ['<svg xmlns="http://www.w3.org/2000/svg"><script>x</script></svg>'],
      "logo.svg",
      { type: "image/svg+xml" },
    );
    expect(await uploadLogoAction({ file: svg })).toMatchObject({
      ok: false,
      code: "invalid_type",
    });
    expect(
      await uploadLogoAction({ file: new File(["hola"], "logo.png", { type: "image/png" }) }),
    ).toMatchObject({ ok: false });
    expect((await getSetting("business.brand")).logoKey).toBeNull();
    expect(storage.publicObjects.size).toBe(0);
  });
});

describe("plataforma (solo superadmin)", () => {
  it("la clave pública de Turnstile la cambia solo el superadmin, junto con los módulos", async () => {
    asSuperadmin();
    expect(await getSetting("platform.captcha")).toEqual({ turnstileSiteKey: "" });
    expect(
      await savePlatformAction({
        modules: ["cms"],
        theme: "default",
        turnstileSiteKey: " 0x4AAA-clave ",
      }),
    ).toMatchObject({ ok: true });
    expect(await getSetting("platform.captcha")).toEqual({ turnstileSiteKey: "0x4AAA-clave" });
    // Sin mandar la clave, no se toca.
    expect(await savePlatformAction({ modules: ["cms"], theme: "default" })).toMatchObject({
      ok: true,
    });
    expect(await getSetting("platform.captcha")).toEqual({ turnstileSiteKey: "0x4AAA-clave" });
    await asAdmin();
    expect(
      await savePlatformAction({ modules: ["cms"], theme: "default", turnstileSiteKey: "otra" }),
    ).toMatchObject({ ok: false, code: "superadmin_only" });
  });

  it("un admin del cliente no puede cambiar los módulos ni el tema, aunque tenga el permiso de configuración", async () => {
    await asAdmin();
    expect(await savePlatformAction({ modules: ["bookings"], theme: "otro" })).toMatchObject({
      ok: false,
      code: "superadmin_only",
    });
    expect(await getSetting("platform.modules")).toEqual([]);
    expect(await db.select().from(auditLog)).toHaveLength(0);
  });

  it("el superadmin prende módulos y cambia el tema; queda auditado", async () => {
    asSuperadmin();
    expect(
      await savePlatformAction({ modules: ["bookings", "cms"], theme: "oscuro" }),
    ).toMatchObject({ ok: true });
    expect(await getSetting("platform.modules")).toEqual(["bookings", "cms"]);
    expect(await getSetting("platform.theme")).toBe("oscuro");
    expect((await db.select().from(auditLog)).map((l) => l.action)).toEqual([
      "settings.changed",
      "settings.changed",
    ]);
  });

  it("rechaza módulos que no existen, repetidos o un tema inválido", async () => {
    asSuperadmin();
    expect(await savePlatformAction({ modules: ["inventado"], theme: "default" })).toMatchObject({
      ok: false,
      code: "invalid_setting",
    });
    expect(await savePlatformAction({ modules: ["cms", "cms"], theme: "default" })).toMatchObject({
      ok: false,
    });
    expect(await savePlatformAction({ modules: [], theme: "Tema Con Espacios" })).toMatchObject({
      ok: false,
    });
    expect(await getSetting("platform.modules")).toEqual([]);
  });
});
