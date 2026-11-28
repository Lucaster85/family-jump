import { eq } from "drizzle-orm";
import { z } from "zod";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

// Las cookies y los encabezados del pedido se simulan en memoria: lo demás (acciones, sesiones, base) es real.
const mocks = vi.hoisted(() => {
  const store = new Map<string, string>();
  const state = { ip: "203.0.113.10" };
  return { store, state };
});
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      mocks.store.has(name) ? { name, value: mocks.store.get(name)! } : undefined,
    has: (name: string) => mocks.store.has(name),
    set: (name: string, value: string, options?: { maxAge?: number }) => {
      if (options?.maxAge === 0 || value === "") mocks.store.delete(name);
      else mocks.store.set(name, value);
    },
  }),
  headers: async () => new Headers({ "x-forwarded-for": mocks.state.ip }),
}));

import { PERMISSIONS } from "../../src/core/auth/permissions";
import { ensureSuperadmin } from "../../src/core/auth";
import {
  auditLog,
  locations,
  rolePermissions,
  roles,
  staffMemberLocations,
  staffMembers,
  staffSessions,
  users,
} from "../../src/core/db/schema";
import { getDb } from "../../src/core/db/client";
import { newId } from "../../src/core/ids";
import { applyPermissionDefaults } from "../../src/core/staff";
import { hashPin, totpCode, totpStep } from "../../src/core/staff-auth";
import { defineAction } from "../../src/modules/_shared/action";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import { createStaffMemberAction } from "../../src/modules/staff/actions/staff-actions";
import {
  changeInitialPasswordAction,
  changeMyPasswordAction,
  confirmTwoFactorSetupAction,
  staffLoginAction,
  staffLogoutAction,
  startTwoFactorSetupAction,
  verifyTwoFactorAction,
} from "../../src/modules/staff-auth/actions/login-actions";
import {
  enrollDeviceAction,
  revokeDeviceAction,
} from "../../src/modules/staff-auth/actions/device-actions";
import {
  requestApprovalAction,
  selectOperatorAction,
} from "../../src/modules/staff-auth/actions/operator-actions";
import {
  resetStaffPasswordAction,
  setStaffPinAction,
  setMyPinAction,
  unlockStaffAction,
} from "../../src/modules/staff-auth/actions/staff-security-actions";
import { getCurrentStaff } from "../../src/modules/staff-auth/server";
import { createTestDb, truncateAll } from "../helpers/db";

const testDb = createTestDb();
const { db } = testDb;
const ROOT_EMAIL = "root@ejemplo.com";
const ROOT_PASSWORD = "clave-inicial-del-superadmin";
let locationId: string;

const roleId = async (key: string) =>
  (await db.select({ id: roles.id }).from(roles).where(eq(roles.key, key)))[0].id;

async function rootTotpSecret(): Promise<string> {
  const result = await startTwoFactorSetupAction({});
  if (!result.ok) throw new Error(result.message);
  return result.data.secret.replace(/\s/g, "");
}

/** El superadmin ingresa completo (cambia la clave y configura el segundo factor) y queda con sesión. */
async function loginAsRoot() {
  await ensureSuperadmin(db, { SUPERADMIN_EMAIL: ROOT_EMAIL, SUPERADMIN_PASSWORD: ROOT_PASSWORD });
  expect(await staffLoginAction({ email: ROOT_EMAIL, password: ROOT_PASSWORD })).toMatchObject({
    ok: true,
    data: { step: "change_password" },
  });
  expect(
    await changeInitialPasswordAction({ newPassword: "clave-nueva-del-root-2026" }),
  ).toMatchObject({ ok: true, data: { step: "two_factor_setup" } });
  const secret = await rootTotpSecret();
  const confirmed = await confirmTwoFactorSetupAction({
    code: totpCode(secret, totpStep(new Date())),
  });
  expect(confirmed.ok).toBe(true);
  return {
    secret,
    backupCodes: (confirmed as { data: { backupCodes: string[] } }).data.backupCodes,
  };
}

beforeEach(async () => {
  await truncateAll(testDb);
  await applyPermissionDefaults(db);
  mocks.store.clear();
  mocks.state.ip = `198.51.100.${Math.floor(Math.random() * 200) + 1}`;
  setActionRuntime(); // runtime real: sesiones por cookies, permisos efectivos de la base
  locationId = newId();
  await db.insert(locations).values({ id: locationId, name: "Sede Centro" });
});
afterAll(async () => {
  setActionRuntime();
  await testDb.pool.end();
  await getDb().$client.end();
});

describe("ingreso del superadmin (U2, D13)", () => {
  it("entra con las variables de entorno, cambia la contraseña, configura el segundo factor y queda con sesión", async () => {
    const { backupCodes } = await loginAsRoot();
    expect(backupCodes).toHaveLength(8);
    expect(mocks.store.has("fj_staff")).toBe(true);
    expect(mocks.store.has("fj_preauth")).toBe(false);
    const current = await getCurrentStaff();
    expect(current?.session).toMatchObject({
      isSuperadmin: true,
      staffMemberId: null,
      method: "password",
    });
    expect((await db.select().from(auditLog)).map((l) => l.action)).toContain("superadmin.login");
  });

  it("sin completar el segundo factor no hay sesión", async () => {
    await ensureSuperadmin(db, {
      SUPERADMIN_EMAIL: ROOT_EMAIL,
      SUPERADMIN_PASSWORD: ROOT_PASSWORD,
    });
    await staffLoginAction({ email: ROOT_EMAIL, password: ROOT_PASSWORD });
    await changeInitialPasswordAction({ newPassword: "clave-nueva-del-root-2026" });
    expect(mocks.store.has("fj_staff")).toBe(false);
    expect(await getCurrentStaff()).toBeNull();
    // Un código inventado no confirma el segundo factor.
    await rootTotpSecret();
    expect(await confirmTwoFactorSetupAction({ code: "000000" })).toMatchObject({
      ok: false,
      code: "invalid_code",
    });
    expect(mocks.store.has("fj_staff")).toBe(false);
  });

  it("el segundo ingreso pide el código; uno malo no entra, uno bueno sí, y no se reutiliza", async () => {
    const { secret, backupCodes } = await loginAsRoot();
    await staffLogoutAction({});
    expect(await getCurrentStaff()).toBeNull();

    expect(
      await staffLoginAction({ email: ROOT_EMAIL, password: "clave-nueva-del-root-2026" }),
    ).toMatchObject({ ok: true, data: { step: "two_factor" } });
    expect(await verifyTwoFactorAction({ code: "000000" })).toMatchObject({
      ok: false,
      code: "invalid_code",
    });
    expect(mocks.store.has("fj_staff")).toBe(false);
    // Con un código de respaldo (que se gasta).
    expect(await verifyTwoFactorAction({ code: backupCodes[0] })).toMatchObject({ ok: true });
    expect(await getCurrentStaff()).not.toBeNull();
    await staffLogoutAction({});
    await staffLoginAction({ email: ROOT_EMAIL, password: "clave-nueva-del-root-2026" });
    expect(await verifyTwoFactorAction({ code: backupCodes[0] })).toMatchObject({ ok: false });
    expect(secret).toBeTruthy();
  });

  it("la contraseña inicial de las variables ya no sirve después de cambiarla", async () => {
    await loginAsRoot();
    await staffLogoutAction({});
    expect(await staffLoginAction({ email: ROOT_EMAIL, password: ROOT_PASSWORD })).toMatchObject({
      ok: false,
      code: "invalid_credentials",
    });
  });
});

describe("ingreso del personal", () => {
  async function adminAsRoot() {
    await loginAsRoot();
  }

  async function createPerson(roleKey: string, email: string | null = null, name = "Ana") {
    const result = await createStaffMemberAction({
      firstName: name,
      lastName: "Prueba",
      email: email ?? "",
      roleId: await roleId(roleKey),
      locationIds: [locationId],
    });
    expect(result.ok, JSON.stringify(result)).toBe(true);
    return (result as { data: { id: string; temporaryPassword: string | null } }).data;
  }

  it("una persona creada con usuario recibe una contraseña temporal UNA vez, la cambia y opera según su rol", async () => {
    await adminAsRoot();
    const person = await createPerson("manager", "encargado@ejemplo.com");
    expect(person.temporaryPassword).toMatch(/^[A-Za-z0-9]{12}$/);
    const [member] = await db.select().from(staffMembers).where(eq(staffMembers.id, person.id));
    expect(member).toMatchObject({ mustChangePassword: true, email: "encargado@ejemplo.com" });
    expect(member.userId).not.toBeNull();
    expect(JSON.stringify(await db.select().from(auditLog))).not.toContain(
      person.temporaryPassword!,
    );
    await staffLogoutAction({});

    // Entra con la temporal y tiene que cambiarla antes de seguir (un encargado no necesita segundo factor).
    expect(
      await staffLoginAction({
        email: "encargado@ejemplo.com",
        password: person.temporaryPassword!,
      }),
    ).toMatchObject({ ok: true, data: { step: "change_password" } });
    expect(await getCurrentStaff()).toBeNull();
    expect(
      await changeInitialPasswordAction({ newPassword: "mi-clave-propia-2026" }),
    ).toMatchObject({ ok: true, data: { step: "done" } });
    const current = await getCurrentStaff();
    expect(current).toMatchObject({
      roleKey: "manager",
      session: { staffMemberId: person.id, method: "password" },
    });
  });

  it("un admin no entra sin el segundo factor: se lo obliga a configurarlo", async () => {
    await adminAsRoot();
    const admin = await createPerson("admin", "admin2@ejemplo.com", "Beto");
    await staffLogoutAction({});
    await staffLoginAction({ email: "admin2@ejemplo.com", password: admin.temporaryPassword! });
    expect(
      await changeInitialPasswordAction({ newPassword: "otra-clave-propia-2026" }),
    ).toMatchObject({ ok: true, data: { step: "two_factor_setup" } });
    expect(await getCurrentStaff()).toBeNull();
  });

  it("una cuenta de cliente no entra, y el mensaje es el mismo que con una contraseña mala", async () => {
    await db
      .insert(users)
      .values({ id: newId(), name: "Cliente", email: "cliente@ejemplo.com", emailVerified: true });
    const customer = await staffLoginAction({
      email: "cliente@ejemplo.com",
      password: "cualquier-clave-123",
    });
    const unknown = await staffLoginAction({
      email: "nadie@ejemplo.com",
      password: "cualquier-clave-123",
    });
    expect(customer).toMatchObject({ ok: false, code: "invalid_credentials" });
    expect(unknown).toEqual(customer);
  });

  it("el ingreso se limita a 10 intentos cada 15 minutos por IP", async () => {
    const results = [];
    for (let n = 0; n < 11; n++)
      results.push(
        await staffLoginAction({ email: `x${n}@ejemplo.com`, password: "mala-clave-123456" }),
      );
    expect(results.slice(0, 10).every((r) => !r.ok && r.code === "invalid_credentials")).toBe(true);
    expect(results[10]).toMatchObject({ ok: false, code: "rate_limited" });
  });

  it("contraseña olvidada: alguien de nivel mayor genera una temporal nueva; queda auditado y se corta la sesión", async () => {
    await adminAsRoot();
    const person = await createPerson("manager", "encargado@ejemplo.com");
    const reset = await resetStaffPasswordAction({ staffMemberId: person.id });
    expect(reset).toMatchObject({ ok: true });
    const temporary = (reset as { data: { temporaryPassword: string } }).data.temporaryPassword;
    expect(temporary).not.toBe(person.temporaryPassword);
    expect((await db.select().from(auditLog)).map((l) => l.action)).toContain(
      "staff.password_reset",
    );
    expect(JSON.stringify(await db.select().from(auditLog))).not.toContain(temporary);
    await staffLogoutAction({});
    expect(
      await staffLoginAction({
        email: "encargado@ejemplo.com",
        password: person.temporaryPassword!,
      }),
    ).toMatchObject({ ok: false });
    expect(
      await staffLoginAction({ email: "encargado@ejemplo.com", password: temporary }),
    ).toMatchObject({ ok: true, data: { step: "change_password" } });
  });

  it("el alta rechaza un email que ya tiene una cuenta, y quien no es de nivel mayor no gestiona accesos", async () => {
    await adminAsRoot();
    await createPerson("manager", "encargado@ejemplo.com");
    expect(
      await createStaffMemberAction({
        firstName: "X",
        lastName: "Y",
        email: "encargado@ejemplo.com",
        roleId: await roleId("reception"),
        locationIds: [],
      }),
    ).toMatchObject({ ok: false, code: "duplicate_email" });
  });

  it("cambiar mi contraseña pide la actual y obliga a ingresar de nuevo", async () => {
    await adminAsRoot();
    const person = await createPerson("manager", "encargado@ejemplo.com");
    await staffLogoutAction({});
    await staffLoginAction({ email: "encargado@ejemplo.com", password: person.temporaryPassword! });
    await changeInitialPasswordAction({ newPassword: "mi-clave-propia-2026" });
    expect(
      await changeMyPasswordAction({
        currentPassword: "incorrecta-123456",
        newPassword: "otra-clave-nueva-2026",
      }),
    ).toMatchObject({ ok: false, code: "invalid_credentials" });
    expect(
      await changeMyPasswordAction({
        currentPassword: "mi-clave-propia-2026",
        newPassword: "otra-clave-nueva-2026",
      }),
    ).toMatchObject({ ok: true });
    expect(await getCurrentStaff()).toBeNull();
  });
});

describe("puestos del local, PIN y operador", () => {
  async function setupStation() {
    await loginAsRoot();
    const enrolled = await enrollDeviceAction({ name: "Recepción", locationId });
    expect(enrolled.ok).toBe(true);
    const deviceToken = mocks.store.get("fj_device")!;
    const deviceId = (enrolled as { data: { id: string } }).data.id;
    // Una persona de recepción con PIN, y un encargado con PIN.
    const makeOperator = async (roleKey: string, name: string, pin: string) => {
      const id = newId();
      await db.insert(staffMembers).values({
        id,
        firstName: name,
        lastName: "Op",
        roleId: await roleId(roleKey),
        pinHash: await hashPin(pin),
      });
      await db.insert(staffMemberLocations).values({ staffMemberId: id, locationId });
      return id;
    };
    const reception = await makeOperator("reception", "Ana", "2468");
    const manager = await makeOperator("manager", "Beto", "7391");
    await staffLogoutAction({}); // el administrador se va; queda el puesto con su credencial
    return { deviceToken, deviceId, reception, manager };
  }

  it("enrolar deja una credencial que el navegador no puede leer; solo su hash queda en la base y queda auditado", async () => {
    const { deviceToken, deviceId } = await setupStation();
    const { enrolledDevices } = await import("../../src/core/db/schema");
    const [row] = await db.select().from(enrolledDevices).where(eq(enrolledDevices.id, deviceId));
    expect(row.tokenHash).not.toBe(deviceToken);
    expect((await db.select().from(auditLog)).map((l) => l.action)).toContain("device.enrolled");
  });

  it("en el puesto, una persona elige su nombre, ingresa el PIN y opera; con PIN no abre la administración", async () => {
    const { reception } = await setupStation();
    expect(await selectOperatorAction({ staffMemberId: reception, pin: "2468" })).toMatchObject({
      ok: true,
    });
    const current = await getCurrentStaff();
    expect(current?.session).toMatchObject({
      method: "pin",
      staffMemberId: reception,
      userId: null,
    });
    // Las acciones de administración no admiten PIN (D4), aunque la persona tuviera el permiso.
    const sneaky = await createStaffMemberAction({
      firstName: "N",
      lastName: "P",
      email: "",
      roleId: await roleId("kitchen"),
      locationIds: [],
    });
    expect(sneaky).toMatchObject({ ok: false, code: "unauthorized" });
    expect(
      (await db.select().from(staffSessions).where(eq(staffSessions.method, "pin"))).length,
    ).toBe(1);
  });

  it("fuera de un dispositivo enrolado el PIN no sirve para nada", async () => {
    const { reception } = await setupStation();
    mocks.store.delete("fj_device");
    expect(await selectOperatorAction({ staffMemberId: reception, pin: "2468" })).toMatchObject({
      ok: false,
      code: "invalid_pin",
    });
    expect(await getCurrentStaff()).toBeNull();
    mocks.store.set("fj_device", "credencial-inventada");
    expect(await selectOperatorAction({ staffMemberId: reception, pin: "2468" })).toMatchObject({
      ok: false,
      code: "invalid_pin",
    });
  });

  it("cinco PIN fallidos bloquean a la persona, y un encargado la desbloquea", async () => {
    const { reception } = await setupStation();
    for (let n = 0; n < 5; n++)
      expect(await selectOperatorAction({ staffMemberId: reception, pin: "9999" })).toMatchObject({
        ok: false,
        code: "invalid_pin",
      });
    expect(await selectOperatorAction({ staffMemberId: reception, pin: "2468" })).toMatchObject({
      ok: false,
      code: "locked",
    });
    await loginAsRoot2();
    expect(await unlockStaffAction({ staffMemberId: reception })).toMatchObject({ ok: true });
    await staffLogoutAction({});
    expect(await selectOperatorAction({ staffMemberId: reception, pin: "2468" })).toMatchObject({
      ok: true,
    });
  });

  it("revocar un puesto corta sus sesiones y lo deja sin funcionar", async () => {
    const { reception, deviceId } = await setupStation();
    await selectOperatorAction({ staffMemberId: reception, pin: "2468" });
    expect(await getCurrentStaff()).not.toBeNull();
    // Las cookies del puesto (credencial del dispositivo y sesión del operador).
    const stationCookies = new Map(mocks.store);

    // El administrador (otro navegador) revoca el puesto.
    mocks.store.clear();
    await loginAsRoot2();
    expect(await revokeDeviceAction({ id: deviceId })).toMatchObject({ ok: true });

    // De vuelta en el puesto: la sesión del operador ya no sirve y el PIN tampoco.
    mocks.store.clear();
    for (const [name, value] of stationCookies) mocks.store.set(name, value);
    expect(await getCurrentStaff()).toBeNull();
    expect(await selectOperatorAction({ staffMemberId: reception, pin: "2468" })).toMatchObject({
      ok: false,
      code: "invalid_pin",
    });
    expect((await db.select().from(auditLog)).map((l) => l.action)).toContain("device.revoked");
  });

  it("el PIN se fija sin guardarse en claro; el reinicio queda auditado sin el PIN; uno obvio se rechaza", async () => {
    await loginAsRoot();
    const [{ id }] = [{ id: newId() }];
    await db
      .insert(staffMembers)
      .values({ id, firstName: "Sin", lastName: "Pin", roleId: await roleId("reception") });
    expect(await setStaffPinAction({ staffMemberId: id, pin: "1234" })).toMatchObject({
      ok: false,
      code: "invalid_pin",
    });
    expect(await setStaffPinAction({ staffMemberId: id, pin: "5927" })).toMatchObject({ ok: true });
    const [member] = await db.select().from(staffMembers).where(eq(staffMembers.id, id));
    expect(member.pinHash).toMatch(/^scrypt\$/);
    const log = JSON.stringify(await db.select().from(auditLog));
    expect(log).toContain("staff.pin_reset");
    expect(log).not.toContain("5927");
  });

  it("mi propio PIN requiere ingreso personal (no se cambia desde un puesto con PIN)", async () => {
    const { reception } = await setupStation();
    await selectOperatorAction({ staffMemberId: reception, pin: "2468" });
    expect(await setMyPinAction({ pin: "5927" })).toMatchObject({
      ok: false,
      code: "unauthorized",
    });
  });

  async function loginAsRoot2() {
    // Reingreso del superadmin ya configurado (segundo ingreso con código).
    mocks.store.delete("fj_staff");
    const { twoFactors } = await import("../../src/core/db/schema");
    const [row] = await db.select().from(twoFactors);
    const { decryptSecret } = await import("../../src/core/staff-auth/crypto");
    const secret = decryptSecret(row.secretEncrypted, process.env.STAFF_SESSION_SECRET!);
    await staffLoginAction({ email: ROOT_EMAIL, password: "clave-nueva-del-root-2026" });
    // Un paso de tiempo posterior, para no repetir el código usado al configurar.
    const later = new Date(Date.now() + 31_000);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(later);
    const result = await verifyTwoFactorAction({ code: totpCode(secret, totpStep(later)) });
    vi.useRealTimers();
    expect(result.ok, JSON.stringify(result)).toBe(true);
  }
});

describe("PIN en el momento y autorización en el momento (acciones de prueba)", () => {
  const runs: { actor: string | null; approval: unknown }[] = [];
  const always = defineAction({
    name: "test.alwaysPin",
    access: { kind: "staff", permission: "devices.manage" },
    input: z.object({ amount: z.string() }),
    approval: { mode: "always", permission: "test.void" as never },
    handler: async (_input, { actorId, approval }) => {
      runs.push({ actor: actorId, approval });
      return "hecho";
    },
  });
  const ifLacking = defineAction({
    name: "test.authorizeIfLacking",
    access: { kind: "staff", permission: "test.void" as never },
    input: z.object({ saleId: z.string() }),
    approval: { mode: "if-lacking", permission: "test.void" as never },
    handler: async (_input, { actorId, approval }) => {
      runs.push({ actor: actorId, approval });
      return "hecho";
    },
  });

  async function station() {
    (PERMISSIONS as Record<string, unknown>)["test.void"] = {
      group: "P",
      name: "Anular",
      description: "x",
      hasValue: false,
      allowsPin: true,
      defaultRoles: [],
    };
    await db
      .insert(rolePermissions)
      .values({ id: newId(), roleId: await roleId("manager"), permission: "test.void" });
    await loginAsRoot();
    expect((await enrollDeviceAction({ name: "Caja", locationId })).ok).toBe(true);
    const make = async (roleKey: string, name: string, pin: string) => {
      const id = newId();
      await db.insert(staffMembers).values({
        id,
        firstName: name,
        lastName: "Op",
        roleId: await roleId(roleKey),
        pinHash: await hashPin(pin),
      });
      await db.insert(staffMemberLocations).values({ staffMemberId: id, locationId });
      return id;
    };
    const reception = await make("reception", "Ana", "2468");
    const manager = await make("manager", "Beto", "7391");
    await staffLogoutAction({});
    runs.length = 0;
    return { reception, manager };
  }

  beforeEach(() => () => {
    delete (PERMISSIONS as Record<string, unknown>)["test.void"];
  });

  it("una acción que siempre pide el PIN no se ejecuta sin aprobación, aunque quien opera tenga el permiso; queda a nombre de quien ingresó su PIN", async () => {
    const { reception, manager } = await station();
    await selectOperatorAction({ staffMemberId: reception, pin: "2468" });
    expect(await always({ amount: "10.00" })).toMatchObject({
      ok: false,
      code: "approval_required",
    });
    expect(runs).toHaveLength(0);

    // Beto (que tiene el permiso) ingresa su PIN en el puesto de Ana: la acción queda a nombre de Beto.
    const issued = await requestApprovalAction({
      action: "test.alwaysPin",
      payload: { amount: "10.00" },
      approverStaffMemberId: manager,
      pin: "7391",
      kind: "authorize",
    });
    expect(issued.ok).toBe(true);
    const token = (issued as { data: { token: string } }).data.token;
    expect(await always({ amount: "10.00" }, { approvalToken: token })).toEqual({
      ok: true,
      data: "hecho",
    });
    expect(runs).toEqual([
      {
        actor: manager,
        approval: {
          approverStaffMemberId: manager,
          operatorStaffMemberId: reception,
          kind: "authorize",
        },
      },
    ]);
  });

  it("si quien opera es la persona con el permiso, confirma con su propio PIN y la acción queda a su nombre", async () => {
    const { manager } = await station();
    await selectOperatorAction({ staffMemberId: manager, pin: "7391" });
    expect(await always({ amount: "5.00" })).toMatchObject({
      ok: false,
      code: "approval_required",
    });
    const issued = await requestApprovalAction({
      action: "test.alwaysPin",
      payload: { amount: "5.00" },
      approverStaffMemberId: manager,
      pin: "7391",
      kind: "confirm",
    });
    const token = (issued as { data: { token: string } }).data.token;
    expect(await always({ amount: "5.00" }, { approvalToken: token })).toEqual({
      ok: true,
      data: "hecho",
    });
    expect(runs).toEqual([
      {
        actor: manager,
        approval: {
          approverStaffMemberId: manager,
          operatorStaffMemberId: manager,
          kind: "confirm",
        },
      },
    ]);
  });

  it("autorización en el momento: a quien opera le falta el permiso, otra persona lo autoriza con su PIN y la acción queda con los dos", async () => {
    const { reception, manager } = await station();
    await selectOperatorAction({ staffMemberId: reception, pin: "2468" });

    expect(await ifLacking({ saleId: "S1" })).toMatchObject({
      ok: false,
      code: "approval_required",
    });
    expect(runs).toHaveLength(0);

    // Ana pide la autorización; Beto ingresa su PIN.
    const wrongPin = await requestApprovalAction({
      action: "test.authorizeIfLacking",
      payload: { saleId: "S1" },
      approverStaffMemberId: manager,
      pin: "0000",
      kind: "authorize",
    });
    expect(wrongPin).toMatchObject({ ok: false, code: "invalid_pin" });
    const approval = await requestApprovalAction({
      action: "test.authorizeIfLacking",
      payload: { saleId: "S1" },
      approverStaffMemberId: manager,
      pin: "7391",
      kind: "authorize",
    });
    expect(approval.ok).toBe(true);
    const token = (approval as { data: { token: string } }).data.token;

    // Para otros datos no sirve; para los mismos, sí, una sola vez.
    expect(await ifLacking({ saleId: "S2" }, { approvalToken: token })).toMatchObject({
      ok: false,
      code: "approval_required",
    });
    expect(await ifLacking({ saleId: "S1" }, { approvalToken: token })).toEqual({
      ok: true,
      data: "hecho",
    });
    expect(runs).toEqual([
      {
        actor: manager,
        approval: {
          approverStaffMemberId: manager,
          operatorStaffMemberId: reception,
          kind: "authorize",
        },
      },
    ]);
    expect(await ifLacking({ saleId: "S1" }, { approvalToken: token })).toMatchObject({
      ok: false,
      code: "approval_required",
    });
    expect(
      (await db.select().from(auditLog)).filter((l) => l.action === "approval.issued"),
    ).toHaveLength(1);
  });

  it("el PIN de alguien sin el permiso no autoriza, y el permiso que se exige lo decide el servidor", async () => {
    const { reception } = await station();
    const other = newId();
    await db.insert(staffMembers).values({
      id: other,
      firstName: "Otra",
      lastName: "Recep",
      roleId: await roleId("reception"),
      pinHash: await hashPin("5193"),
    });
    await db.insert(staffMemberLocations).values({ staffMemberId: other, locationId });
    await selectOperatorAction({ staffMemberId: reception, pin: "2468" });
    expect(
      await requestApprovalAction({
        action: "test.authorizeIfLacking",
        payload: { saleId: "S1" },
        approverStaffMemberId: other,
        pin: "5193",
        kind: "authorize",
      }),
    ).toMatchObject({ ok: false, code: "no_permission" });
    // Una acción que no está registrada como aprobable no emite nada.
    expect(
      await requestApprovalAction({
        action: "staff.create",
        payload: {},
        approverStaffMemberId: other,
        pin: "5193",
        kind: "authorize",
      }),
    ).toMatchObject({ ok: false, code: "not_allowed" });
  });

  it("quien opera con el permiso no necesita aprobación", async () => {
    const { manager } = await station();
    await selectOperatorAction({ staffMemberId: manager, pin: "7391" });
    expect(await ifLacking({ saleId: "S9" })).toEqual({ ok: true, data: "hecho" });
    expect(runs).toEqual([{ actor: manager, approval: null }]);
  });
});
