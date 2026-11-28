import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext } from "../../src/core/auth/authorize";
import { ensureSuperadmin } from "../../src/core/auth";
import { PERMISSIONS } from "../../src/core/auth/permissions";
import {
  accounts,
  enrolledDevices,
  locations,
  rolePermissions,
  roles,
  staffMemberLocations,
  staffMembers,
  staffSessions,
  twoFactors,
  users,
} from "../../src/core/db/schema";
import { withTransaction } from "../../src/core/db/transaction";
import { newId } from "../../src/core/ids";
import { SETTINGS } from "../../src/core/settings/registry";
import { applyPermissionDefaults, getEffectivePermissions } from "../../src/core/staff";
import {
  APPROVAL_TTL_MS,
  PasswordError,
  beginTwoFactorSetup,
  changePassword,
  confirmTwoFactorSetup,
  consumeApproval,
  createStaffLogin,
  createStaffSession,
  endStaffSession,
  enrollDevice,
  hasTwoFactor,
  hashPin,
  issueApproval,
  listOperators,
  loadStaffIdentity,
  loginWithPin,
  needsTwoFactor,
  resetPasswordToTemporary,
  resetTwoFactor,
  resolveDevice,
  resolveStaffSession,
  revokeDevice,
  setPin,
  totpCode,
  totpStep,
  unlockPin,
  verifyPinAtDevice,
  verifyStaffCredentials,
  verifyTwoFactor,
  type SecurityConfig,
} from "../../src/core/staff-auth";
import { decryptSecret } from "../../src/core/staff-auth/crypto";
import { createTestDb, truncateAll } from "../helpers/db";

const testDb = createTestDb();
const { db } = testDb;
const SECRET = "una-clave-de-instancia-de-al-menos-32-caracteres";
const security: SecurityConfig = SETTINGS["business.security"].defaultValue;
const T0 = new Date("2026-03-16T12:00:00.000Z");
const minutes = (n: number) => new Date(T0.getTime() + n * 60_000);

let locationId: string;

async function roleId(key: string) {
  return (await db.select({ id: roles.id }).from(roles).where(eq(roles.key, key)))[0].id;
}

/** Persona con usuario y contraseña temporal. */
async function staffWithLogin(roleKey: string, name = roleKey) {
  const staffId = newId();
  const login = await withTransaction(
    (tx) => createStaffLogin(tx, { email: `${name}@ejemplo.com`, name }),
    { db },
  );
  await db.insert(staffMembers).values({
    id: staffId,
    userId: login.userId,
    firstName: name,
    lastName: "Prueba",
    email: `${name}@ejemplo.com`,
    roleId: await roleId(roleKey),
    mustChangePassword: true,
  });
  await db.insert(staffMemberLocations).values({ staffMemberId: staffId, locationId });
  return {
    staffId,
    userId: login.userId,
    email: `${name}@ejemplo.com`,
    password: login.temporaryPassword,
  };
}

/** Persona que opera solo con PIN en la sede. */
async function operator(
  roleKey: string,
  name: string,
  pin: string | null = "2468",
  inLocation = true,
) {
  const id = newId();
  await db.insert(staffMembers).values({
    id,
    firstName: name,
    lastName: "Op",
    roleId: await roleId(roleKey),
    pinHash: pin ? await hashPin(pin) : null,
  });
  if (inLocation) await db.insert(staffMemberLocations).values({ staffMemberId: id, locationId });
  return id;
}

const authContextFor = (id: string): AuthContext => ({
  session: {
    staffMemberId: id,
    userId: null,
    isSuperadmin: false,
    method: "pin",
    locationIds: [locationId],
  },
  getPermissions: (staffId) => getEffectivePermissions(db, staffId),
  isModuleEnabled: async () => true,
});

async function device(name = "Recepción") {
  const { id, token } = await enrollDevice(db, SECRET, { name, locationId });
  return { id, token, row: (await resolveDevice(db, SECRET, token, T0))! };
}

beforeEach(async () => {
  await truncateAll(testDb);
  await applyPermissionDefaults(db);
  locationId = newId();
  await db.insert(locations).values({ id: locationId, name: "Sede Centro" });
});
afterAll(async () => {
  await testDb.pool.end();
});

describe("ingreso con usuario y contraseña", () => {
  it("una persona con ficha activa entra con la contraseña temporal y se le pide cambiarla", async () => {
    const person = await staffWithLogin("manager");
    const identity = await verifyStaffCredentials(db, person.email.toUpperCase(), person.password);
    expect(identity).toMatchObject({
      userId: person.userId,
      staffMemberId: person.staffId,
      isSuperadmin: false,
      roleKey: "manager",
      mustChangePassword: true,
    });
  });

  it("el mensaje es el mismo si la contraseña es mala, la cuenta no existe o está inactiva", async () => {
    const person = await staffWithLogin("manager");
    expect(await verifyStaffCredentials(db, person.email, "contraseña-equivocada")).toBeNull();
    expect(await verifyStaffCredentials(db, "nadie@ejemplo.com", "lo-que-sea-1234")).toBeNull();
    await db
      .update(staffMembers)
      .set({ isActive: false })
      .where(eq(staffMembers.id, person.staffId));
    expect(await verifyStaffCredentials(db, person.email, person.password)).toBeNull();
    await db
      .update(staffMembers)
      .set({ isActive: true })
      .where(eq(staffMembers.id, person.staffId));
    await db.update(users).set({ status: "disabled" }).where(eq(users.id, person.userId));
    expect(await verifyStaffCredentials(db, person.email, person.password)).toBeNull();
  });

  it("una cuenta de cliente (sin ficha de personal) nunca entra al sistema interno", async () => {
    const customerId = newId();
    const login = await withTransaction(
      (tx) => createStaffLogin(tx, { email: "cliente@ejemplo.com", name: "Cliente" }),
      { db },
    );
    expect(login.userId).toBeDefined();
    await db.update(users).set({ name: "Cliente" }).where(eq(users.id, login.userId));
    // Tiene usuario y contraseña, pero ninguna ficha de personal: no entra.
    expect(
      await verifyStaffCredentials(db, "cliente@ejemplo.com", login.temporaryPassword),
    ).toBeNull();
    expect(customerId).toBeDefined();
  });

  it("el alta con usuario rechaza un email que ya tiene una cuenta", async () => {
    await staffWithLogin("manager");
    await expect(
      withTransaction(
        (tx) => createStaffLogin(tx, { email: "manager@ejemplo.com", name: "Otro" }),
        { db },
      ),
    ).rejects.toBeInstanceOf(PasswordError);
  });

  it("la contraseña temporal obliga a cambiarla: al cambiarla se apaga la marca y se cortan las sesiones", async () => {
    const person = await staffWithLogin("manager");
    const session = await createStaffSession(
      db,
      SECRET,
      security,
      { staffMemberId: person.staffId, userId: person.userId, method: "password" },
      T0,
    );
    await changePassword(db, {
      userId: person.userId,
      newPassword: "una-contraseña-nueva-123",
      security,
    });
    expect((await loadStaffIdentity(db, person.userId))?.mustChangePassword).toBe(false);
    expect(await verifyStaffCredentials(db, person.email, person.password)).toBeNull(); // la temporal ya no sirve
    expect(
      await verifyStaffCredentials(db, person.email, "una-contraseña-nueva-123"),
    ).not.toBeNull();
    expect(await resolveStaffSession(db, SECRET, security, session.token, minutes(1))).toBeNull();
  });

  it("la contraseña nueva respeta el mínimo configurado", async () => {
    const person = await staffWithLogin("manager");
    await expect(
      changePassword(db, { userId: person.userId, newPassword: "corta", security }),
    ).rejects.toThrow(/al menos 10/);
  });

  it("contraseña olvidada: se genera una temporal nueva, hay que cambiarla y se cortan las sesiones", async () => {
    const person = await staffWithLogin("manager");
    await changePassword(db, {
      userId: person.userId,
      newPassword: "mi-contraseña-propia-1",
      security,
    });
    const session = await createStaffSession(
      db,
      SECRET,
      security,
      { staffMemberId: person.staffId, userId: person.userId, method: "password" },
      T0,
    );
    const temporary = await resetPasswordToTemporary(db, person.userId);
    expect(await verifyStaffCredentials(db, person.email, "mi-contraseña-propia-1")).toBeNull();
    expect(await verifyStaffCredentials(db, person.email, temporary)).toMatchObject({
      mustChangePassword: true,
    });
    expect(await resolveStaffSession(db, SECRET, security, session.token, minutes(1))).toBeNull();
  });

  it("el superadmin entra con la contraseña de las variables de entorno y tiene que cambiarla", async () => {
    await ensureSuperadmin(db, {
      SUPERADMIN_EMAIL: "root@ejemplo.com",
      SUPERADMIN_PASSWORD: "clave-inicial-del-superadmin",
    });
    const identity = await verifyStaffCredentials(
      db,
      "root@ejemplo.com",
      "clave-inicial-del-superadmin",
    );
    expect(identity).toMatchObject({
      isSuperadmin: true,
      staffMemberId: null,
      mustChangePassword: true,
    });
    await changePassword(db, {
      userId: identity!.userId,
      newPassword: "clave-nueva-del-superadmin-9",
      security,
    });
    expect((await loadStaffIdentity(db, identity!.userId))?.mustChangePassword).toBe(false);
  });
});

describe("segundo factor", () => {
  it("es obligatorio para el admin y el superadmin, no para el resto", () => {
    expect(needsTwoFactor({ isSuperadmin: true, roleKey: null })).toBe(true);
    expect(needsTwoFactor({ isSuperadmin: false, roleKey: "admin" })).toBe(true);
    expect(needsTwoFactor({ isSuperadmin: false, roleKey: "manager" })).toBe(false);
    expect(needsTwoFactor({ isSuperadmin: false, roleKey: "reception" })).toBe(false);
  });

  it("se configura con un primer código, entrega 8 códigos de respaldo y guarda el secreto cifrado", async () => {
    const admin = await staffWithLogin("admin");
    expect(await hasTwoFactor(db, admin.userId)).toBe(false);
    const { secret } = await beginTwoFactorSetup(db, SECRET, admin.userId);

    expect(await confirmTwoFactorSetup(db, SECRET, admin.userId, "000000", T0)).toBeNull(); // código malo
    const confirmed = await confirmTwoFactorSetup(
      db,
      SECRET,
      admin.userId,
      totpCode(secret, totpStep(T0)),
      T0,
    );
    expect(confirmed?.backupCodes).toHaveLength(8);
    expect(await hasTwoFactor(db, admin.userId)).toBe(true);

    const [row] = await db.select().from(twoFactors);
    expect(row.secretEncrypted).not.toContain(secret);
    expect(decryptSecret(row.secretEncrypted, SECRET)).toBe(secret);
    expect(JSON.stringify(row.backupCodeHashes)).not.toContain(
      confirmed!.backupCodes[0].replace("-", ""),
    );
    await expect(beginTwoFactorSetup(db, SECRET, admin.userId)).rejects.toThrow(/ya está activado/);
  });

  it("verifica códigos de la aplicación y no deja reutilizarlos", async () => {
    const admin = await staffWithLogin("admin");
    const { secret } = await beginTwoFactorSetup(db, SECRET, admin.userId);
    await confirmTwoFactorSetup(db, SECRET, admin.userId, totpCode(secret, totpStep(T0)), T0);

    const later = new Date(T0.getTime() + 60_000);
    const code = totpCode(secret, totpStep(later));
    expect(await verifyTwoFactor(db, SECRET, admin.userId, code, later)).toBe(true);
    expect(await verifyTwoFactor(db, SECRET, admin.userId, code, later)).toBe(false); // ya usado
    expect(await verifyTwoFactor(db, SECRET, admin.userId, "123456", later)).toBe(false);
    expect(await verifyTwoFactor(db, SECRET, newId(), code, later)).toBe(false);
  });

  it("los códigos de respaldo sirven una sola vez", async () => {
    const admin = await staffWithLogin("admin");
    const { secret } = await beginTwoFactorSetup(db, SECRET, admin.userId);
    const { backupCodes } = (await confirmTwoFactorSetup(
      db,
      SECRET,
      admin.userId,
      totpCode(secret, totpStep(T0)),
      T0,
    ))!;
    expect(await verifyTwoFactor(db, SECRET, admin.userId, backupCodes[0], T0)).toBe(true);
    expect(await verifyTwoFactor(db, SECRET, admin.userId, backupCodes[0], T0)).toBe(false);
    expect(await verifyTwoFactor(db, SECRET, admin.userId, backupCodes[1].toLowerCase(), T0)).toBe(
      true,
    );
  });

  it("reiniciarlo obliga a configurarlo de nuevo", async () => {
    const admin = await staffWithLogin("admin");
    const { secret } = await beginTwoFactorSetup(db, SECRET, admin.userId);
    await confirmTwoFactorSetup(db, SECRET, admin.userId, totpCode(secret, totpStep(T0)), T0);
    expect(await resetTwoFactor(db, admin.userId)).toBe(true);
    expect(await hasTwoFactor(db, admin.userId)).toBe(false);
    expect(await resetTwoFactor(db, admin.userId)).toBe(false);
  });
});

describe("sesiones del personal", () => {
  it("la sesión con contraseña dura 12 horas y se cierra a los 30 minutos sin uso", async () => {
    const person = await staffWithLogin("manager");
    const { token } = await createStaffSession(
      db,
      SECRET,
      security,
      { staffMemberId: person.staffId, userId: person.userId, method: "password" },
      T0,
    );
    const resolved = await resolveStaffSession(db, SECRET, security, token, minutes(10));
    expect(resolved).toMatchObject({
      roleKey: "manager",
      session: {
        staffMemberId: person.staffId,
        method: "password",
        isSuperadmin: false,
        locationIds: [locationId],
      },
    });

    // Cada uso renueva el "sin uso": 10 + 25 minutos sigue viva.
    expect(await resolveStaffSession(db, SECRET, security, token, minutes(35))).not.toBeNull();
    // 31 minutos sin uso: se cierra.
    expect(await resolveStaffSession(db, SECRET, security, token, minutes(66))).toBeNull();
    expect(await resolveStaffSession(db, SECRET, security, token, minutes(67))).toBeNull();
  });

  it("vence a las 12 horas aunque se use todo el tiempo", async () => {
    const person = await staffWithLogin("manager");
    const { token } = await createStaffSession(
      db,
      SECRET,
      security,
      { staffMemberId: person.staffId, userId: person.userId, method: "password" },
      T0,
    );
    for (let m = 20; m < 12 * 60; m += 20)
      expect(await resolveStaffSession(db, SECRET, security, token, minutes(m))).not.toBeNull();
    expect(await resolveStaffSession(db, SECRET, security, token, minutes(12 * 60 + 5))).toBeNull();
  });

  it("la credencial en la base es un hash y una credencial inventada no resuelve nada", async () => {
    const person = await staffWithLogin("manager");
    const { token } = await createStaffSession(
      db,
      SECRET,
      security,
      { staffMemberId: person.staffId, userId: person.userId, method: "password" },
      T0,
    );
    const [row] = await db.select().from(staffSessions);
    expect(row.tokenHash).not.toBe(token);
    expect(row.tokenHash).toHaveLength(64);
    expect(await resolveStaffSession(db, SECRET, security, "inventada", T0)).toBeNull();
    expect(await resolveStaffSession(db, SECRET, security, undefined, T0)).toBeNull();
    expect(
      await resolveStaffSession(
        db,
        "otra-clave-de-instancia-de-32-caracteres!!",
        security,
        token,
        T0,
      ),
    ).toBeNull();
  });

  it("cerrar sesión la termina; una persona desactivada pierde la sesión; el superadmin tiene la suya", async () => {
    const person = await staffWithLogin("manager");
    const { token } = await createStaffSession(
      db,
      SECRET,
      security,
      { staffMemberId: person.staffId, userId: person.userId, method: "password" },
      T0,
    );
    await endStaffSession(db, SECRET, token, minutes(1));
    expect(await resolveStaffSession(db, SECRET, security, token, minutes(2))).toBeNull();

    const second = await createStaffSession(
      db,
      SECRET,
      security,
      { staffMemberId: person.staffId, userId: person.userId, method: "password" },
      T0,
    );
    await db
      .update(staffMembers)
      .set({ isActive: false })
      .where(eq(staffMembers.id, person.staffId));
    expect(await resolveStaffSession(db, SECRET, security, second.token, minutes(1))).toBeNull();

    await ensureSuperadmin(db, {
      SUPERADMIN_EMAIL: "root@ejemplo.com",
      SUPERADMIN_PASSWORD: "clave-inicial-del-superadmin",
    });
    const [root] = await db.select().from(users).where(eq(users.isSuperadmin, true));
    const rootSession = await createStaffSession(
      db,
      SECRET,
      security,
      { staffMemberId: null, userId: root.id, method: "password" },
      T0,
    );
    expect(
      await resolveStaffSession(db, SECRET, security, rootSession.token, minutes(1)),
    ).toMatchObject({ session: { isSuperadmin: true, staffMemberId: null, userId: root.id } });
  });
});

describe("puestos del local y PIN", () => {
  it("enrolar un puesto da una credencial propia (solo su hash queda en la base) y revocarlo corta sus sesiones", async () => {
    const station = await device();
    const [row] = await db.select().from(enrolledDevices);
    expect(row.tokenHash).not.toBe(station.token);
    expect(await resolveDevice(db, SECRET, station.token)).not.toBeNull();
    expect(await resolveDevice(db, SECRET, "inventada")).toBeNull();

    const op = await operator("reception", "Ana");
    const login = await loginWithPin(
      db,
      SECRET,
      security,
      { device: station.row, staffMemberId: op, pin: "2468" },
      T0,
    );
    expect(login.kind).toBe("ok");
    const token = (login as { token: string }).token;
    expect(await resolveStaffSession(db, SECRET, security, token, minutes(1))).not.toBeNull();

    expect(await revokeDevice(db, station.id, null, minutes(2))).toBe(true);
    expect(await resolveStaffSession(db, SECRET, security, token, minutes(3))).toBeNull(); // revocar corta sus sesiones
    expect(await resolveDevice(db, SECRET, station.token)).toBeNull();
    expect(await revokeDevice(db, station.id, null)).toBe(false);
  });

  it("el PIN no sirve fuera de un dispositivo enrolado", async () => {
    const op = await operator("reception", "Ana");
    expect(
      await loginWithPin(db, SECRET, security, { device: null, staffMemberId: op, pin: "2468" }),
    ).toEqual({ kind: "invalid" });
    expect(await db.select().from(staffSessions)).toHaveLength(0);
  });

  it("sin operador activo solo se ofrecen las personas de esa sede que tienen PIN", async () => {
    const station = await device();
    await operator("reception", "Ana");
    await operator("manager", "Beto");
    await operator("reception", "SinPin", null);
    await operator("reception", "OtraSede", "2468", false);
    const inactive = await operator("reception", "Inactiva");
    await db.update(staffMembers).set({ isActive: false }).where(eq(staffMembers.id, inactive));
    expect((await listOperators(db, station.row)).map((o) => o.name)).toEqual([
      "Ana Op",
      "Beto Op",
    ]);
  });

  it("la sesión con PIN se cierra a los 5 minutos sin uso", async () => {
    const station = await device();
    const op = await operator("reception", "Ana");
    const login = (await loginWithPin(
      db,
      SECRET,
      security,
      { device: station.row, staffMemberId: op, pin: "2468" },
      T0,
    )) as { token: string };
    const resolved = await resolveStaffSession(db, SECRET, security, login.token, minutes(4));
    expect(resolved).toMatchObject({
      session: { method: "pin", staffMemberId: op, userId: null },
      deviceId: station.id,
    });
    expect(await resolveStaffSession(db, SECRET, security, login.token, minutes(10))).toBeNull();
  });

  it("un PIN de alguien que no trabaja en la sede del puesto o no tiene PIN no sirve", async () => {
    const station = await device();
    const elsewhere = await operator("reception", "Lejos", "2468", false);
    const noPin = await operator("reception", "SinPin", null);
    expect(
      await loginWithPin(db, SECRET, security, {
        device: station.row,
        staffMemberId: elsewhere,
        pin: "2468",
      }),
    ).toEqual({ kind: "invalid" });
    expect(
      await loginWithPin(db, SECRET, security, {
        device: station.row,
        staffMemberId: noPin,
        pin: "2468",
      }),
    ).toEqual({ kind: "invalid" });
  });

  it("cinco PIN fallidos bloquean a la persona 15 minutos; un desbloqueo la libera", async () => {
    const station = await device();
    const op = await operator("reception", "Ana");
    for (let n = 0; n < 5; n++) {
      expect(
        await loginWithPin(
          db,
          SECRET,
          security,
          { device: station.row, staffMemberId: op, pin: "9999" },
          T0,
        ),
      ).toEqual({ kind: "invalid" });
    }
    // Ahora ni el PIN correcto sirve.
    const locked = await loginWithPin(
      db,
      SECRET,
      security,
      { device: station.row, staffMemberId: op, pin: "2468" },
      minutes(5),
    );
    expect(locked).toMatchObject({ kind: "person_locked" });
    expect((locked as { until: Date }).until.getTime()).toBe(T0.getTime() + 15 * 60_000);
    // Pasados los 15 minutos, vuelve a andar.
    expect(
      (
        await loginWithPin(
          db,
          SECRET,
          security,
          { device: station.row, staffMemberId: op, pin: "2468" },
          minutes(16),
        )
      ).kind,
    ).toBe("ok");

    for (let n = 0; n < 5; n++)
      await loginWithPin(
        db,
        SECRET,
        security,
        { device: station.row, staffMemberId: op, pin: "9999" },
        minutes(20),
      );
    expect(
      (
        await loginWithPin(
          db,
          SECRET,
          security,
          { device: station.row, staffMemberId: op, pin: "2468" },
          minutes(21),
        )
      ).kind,
    ).toBe("person_locked");
    await unlockPin(db, op);
    expect(
      (
        await loginWithPin(
          db,
          SECRET,
          security,
          { device: station.row, staffMemberId: op, pin: "2468" },
          minutes(22),
        )
      ).kind,
    ).toBe("ok");
  });

  it("un PIN correcto reinicia la cuenta de fallidos", async () => {
    const station = await device();
    const op = await operator("reception", "Ana");
    for (let n = 0; n < 4; n++)
      await loginWithPin(
        db,
        SECRET,
        security,
        { device: station.row, staffMemberId: op, pin: "9999" },
        T0,
      );
    expect(
      (
        await loginWithPin(
          db,
          SECRET,
          security,
          { device: station.row, staffMemberId: op, pin: "2468" },
          T0,
        )
      ).kind,
    ).toBe("ok");
    for (let n = 0; n < 4; n++)
      await loginWithPin(
        db,
        SECRET,
        security,
        { device: station.row, staffMemberId: op, pin: "9999" },
        T0,
      );
    expect(
      (
        await loginWithPin(
          db,
          SECRET,
          security,
          { device: station.row, staffMemberId: op, pin: "2468" },
          T0,
        )
      ).kind,
    ).toBe("ok");
  });

  it("quince PIN fallidos (de distintas personas) bloquean el puesto 15 minutos", async () => {
    const station = await device();
    const people = await Promise.all(["A", "B", "C"].map((name) => operator("reception", name)));
    for (let n = 0; n < 15; n++) {
      const row = (await resolveDevice(db, SECRET, station.token, T0))!;
      await loginWithPin(
        db,
        SECRET,
        security,
        { device: row, staffMemberId: people[n % 3], pin: "9999" },
        T0,
      );
    }
    const row = (await resolveDevice(db, SECRET, station.token, T0))!;
    const blocked = await loginWithPin(
      db,
      SECRET,
      security,
      { device: row, staffMemberId: people[0], pin: "2468" },
      minutes(1),
    );
    expect(blocked).toMatchObject({ kind: "device_locked" });
    expect(
      (
        await resolveDevice(db, SECRET, station.token, minutes(16)).then((d) =>
          loginWithPin(
            db,
            SECRET,
            security,
            { device: d, staffMemberId: people[1], pin: "2468" },
            minutes(16),
          ),
        )
      ).kind,
    ).toBe("ok");
  });

  it("al fijar un PIN se valida que no sea obvio y se cortan las sesiones de esa persona", async () => {
    const station = await device();
    const op = await operator("reception", "Ana");
    const login = (await loginWithPin(
      db,
      SECRET,
      security,
      { device: station.row, staffMemberId: op, pin: "2468" },
      T0,
    )) as { token: string };
    await expect(setPin(db, security, op, "1111")).rejects.toThrow(/iguales/);
    await expect(setPin(db, security, op, "1234")).rejects.toThrow(/secuencia/);
    await expect(setPin(db, security, op, "12")).rejects.toThrow(/entre 4 y 6/);
    await setPin(db, security, op, "7391");
    expect(await resolveStaffSession(db, SECRET, security, login.token, minutes(1))).toBeNull();
    expect(
      (
        await verifyPinAtDevice(db, security, {
          device: station.row,
          staffMemberId: op,
          pin: "7391",
        })
      ).kind,
    ).toBe("ok");
    expect(
      (
        await verifyPinAtDevice(db, security, {
          device: station.row,
          staffMemberId: op,
          pin: "2468",
        })
      ).kind,
    ).toBe("invalid");
    const [member] = await db.select().from(staffMembers).where(eq(staffMembers.id, op));
    expect(member.pinHash).not.toContain("7391");
  });
});

describe("PIN en el momento y autorización en el momento (aprobaciones de un solo uso)", () => {
  const payload = { saleId: "S1", amount: "100.00" };

  // En la etapa 0 ningún permiso real admite PIN (D4): se usa uno de prueba, que el encargado recibe por su rol.
  beforeEach(async () => {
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
    return () => {
      delete (PERMISSIONS as Record<string, unknown>)["test.void"];
    };
  });

  async function setup() {
    const station = await device();
    const operatorId = await operator("reception", "Operadora");
    const managerId = await operator("manager", "Encargado", "7391");
    return { station, operatorId, managerId };
  }

  const issue = (
    s: Awaited<ReturnType<typeof setup>>,
    overrides: Partial<Parameters<typeof issueApproval>[3]> = {},
    now = T0,
  ) =>
    issueApproval(
      db,
      SECRET,
      security,
      {
        device: s.station.row,
        kind: "authorize",
        action: "sales.void",
        payload,
        permission: "test.void" as never,
        operatorStaffMemberId: s.operatorId,
        approverStaffMemberId: s.managerId,
        pin: "7391",
        authContextFor,
        ...overrides,
      },
      now,
    );

  it("otra persona con el permiso autoriza con su PIN, y la aprobación se consume una sola vez", async () => {
    const s = await setup();
    const issued = await issue(s);
    expect(issued.kind).toBe("ok");
    const token = (issued as { token: string }).token;
    const first = await consumeApproval(
      db,
      SECRET,
      { token, action: "sales.void", payload, deviceId: s.station.id },
      minutes(1),
    );
    expect(first).toEqual({
      kind: "ok",
      approverStaffMemberId: s.managerId,
      operatorStaffMemberId: s.operatorId,
      approvalKind: "authorize",
    });
    expect(
      await consumeApproval(
        db,
        SECRET,
        { token, action: "sales.void", payload, deviceId: s.station.id },
        minutes(1),
      ),
    ).toEqual({ kind: "invalid" });
  });

  it("dos usos a la vez: solo uno pasa", async () => {
    const s = await setup();
    const token = ((await issue(s)) as { token: string }).token;
    const results = await Promise.all(
      [1, 2, 3].map(() =>
        consumeApproval(
          db,
          SECRET,
          { token, action: "sales.void", payload, deviceId: s.station.id },
          minutes(1),
        ),
      ),
    );
    expect(results.filter((r) => r.kind === "ok")).toHaveLength(1);
  });

  it("vence a los 2 minutos", async () => {
    const s = await setup();
    const token = ((await issue(s)) as { token: string }).token;
    expect(APPROVAL_TTL_MS).toBe(120_000);
    expect(
      await consumeApproval(
        db,
        SECRET,
        { token, action: "sales.void", payload, deviceId: s.station.id },
        new Date(T0.getTime() + 121_000),
      ),
    ).toEqual({ kind: "invalid" });
  });

  it("no vale para otra acción, para otros datos ni para otro puesto", async () => {
    const s = await setup();
    const token = ((await issue(s)) as { token: string }).token;
    const other = await device("Otra caja");
    const args = { token, action: "sales.void", payload, deviceId: s.station.id };
    expect(
      await consumeApproval(db, SECRET, { ...args, action: "sales.refund" }, minutes(1)),
    ).toEqual({ kind: "invalid" });
    expect(
      await consumeApproval(
        db,
        SECRET,
        { ...args, payload: { ...payload, amount: "999.00" } },
        minutes(1),
      ),
    ).toEqual({ kind: "invalid" });
    expect(await consumeApproval(db, SECRET, { ...args, deviceId: other.id }, minutes(1))).toEqual({
      kind: "invalid",
    });
    expect(await consumeApproval(db, SECRET, { ...args, token: "inventado" }, minutes(1))).toEqual({
      kind: "invalid",
    });
    // Ninguno de los intentos fallidos la gastó: con los datos correctos todavía sirve.
    expect((await consumeApproval(db, SECRET, args, minutes(1))).kind).toBe("ok");
  });

  it("los datos se comparan por su forma canónica (el orden de las claves no importa)", async () => {
    const s = await setup();
    const token = ((await issue(s)) as { token: string }).token;
    expect(
      (
        await consumeApproval(
          db,
          SECRET,
          {
            token,
            action: "sales.void",
            payload: { amount: "100.00", saleId: "S1" },
            deviceId: s.station.id,
          },
          minutes(1),
        )
      ).kind,
    ).toBe("ok");
  });

  it("el PIN de alguien sin el permiso no autoriza nada", async () => {
    const s = await setup();
    const receptionist = await operator("reception", "OtraRecep", "5193");
    expect(await issue(s, { approverStaffMemberId: receptionist, pin: "5193" })).toEqual({
      kind: "no_permission",
    });
    expect(
      await db.select().from((await import("../../src/core/db/schema")).actionApprovals),
    ).toHaveLength(0);
  });

  it("autorizar es de OTRA persona; confirmar con el propio PIN sí la puede hacer quien opera", async () => {
    const s = await setup();
    expect(
      await issue(s, {
        approverStaffMemberId: s.operatorId,
        operatorStaffMemberId: s.operatorId,
        pin: "2468",
      }),
    ).toEqual({ kind: "no_permission" });
    // "PIN en el momento": quien opera ingresa su PIN y tiene el permiso (aquí, un encargado que opera).
    const confirmed = await issue(s, {
      kind: "confirm",
      approverStaffMemberId: s.managerId,
      operatorStaffMemberId: s.managerId,
      pin: "7391",
    });
    expect(confirmed.kind).toBe("ok");
    const token = (confirmed as { token: string }).token;
    expect(
      await consumeApproval(
        db,
        SECRET,
        { token, action: "sales.void", payload, deviceId: s.station.id },
        minutes(1),
      ),
    ).toMatchObject({ kind: "ok", approvalKind: "confirm" });
  });

  it("un PIN incorrecto no emite nada y cuenta para el bloqueo de esa persona", async () => {
    const s = await setup();
    for (let n = 0; n < 5; n++)
      expect(await issue(s, { pin: "0000" })).toEqual({ kind: "invalid" });
    expect(await issue(s)).toMatchObject({ kind: "person_locked" });
    expect(await issue(s, {}, minutes(16))).toMatchObject({ kind: "ok" });
  });

  it("sin puesto enrolado no se emite ninguna aprobación con PIN", async () => {
    const s = await setup();
    expect(await issue(s, { device: null })).toEqual({ kind: "invalid" });
  });
});

describe("la base de las pruebas queda coherente", () => {
  it("las tablas de sesiones y aprobaciones están entre las excepciones de auditoría", async () => {
    const { AUDIT_EXCEPTIONS } = await import("../../src/core/db/audit");
    for (const table of ["staff_sessions", "action_approvals", "two_factors"])
      expect(AUDIT_EXCEPTIONS[table]).toBeDefined();
    expect(accounts).toBeDefined();
  });
});
