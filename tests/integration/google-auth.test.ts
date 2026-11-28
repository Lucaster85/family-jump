import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { accounts, sessions, users, verifications } from "../../src/core/db/schema";
import { authRequest, createTestAuth } from "../helpers/auth";
import { createTestDb, truncateAll } from "../helpers/db";

const testDb = createTestDb();
const { db } = testDb;

beforeEach(async () => {
  await truncateAll(testDb);
});
afterAll(async () => {
  await testDb.pool.end();
});

/** Google simulado: acepta cualquier token y devuelve el perfil indicado, sin salir a internet. */
function fakeGoogle(profile: { sub: string; email: string; name: string; emailVerified: boolean }) {
  return {
    verifyIdToken: async () => true,
    getUserInfo: async () => ({
      user: {
        id: profile.sub,
        email: profile.email,
        name: profile.name,
        emailVerified: profile.emailVerified,
        image: null,
      },
      data: profile,
    }),
  };
}

async function googleSignIn(t: ReturnType<typeof createTestAuth>) {
  return authRequest(t.auth, "/sign-in/social", {
    provider: "google",
    idToken: { token: "token-falso" },
  });
}

describe("ingreso con Google (simulado)", () => {
  it("crea la cuenta de un cliente nuevo, verificada, sin contraseña, y abre sesión", async () => {
    const t = createTestAuth(db, {
      googleOverride: fakeGoogle({
        sub: "g-1",
        email: "lu@ejemplo.com",
        name: "Lu",
        emailVerified: true,
      }),
    });
    const response = await googleSignIn(t);
    expect(response.status).toBe(200);

    const [user] = await db.select().from(users).where(eq(users.email, "lu@ejemplo.com"));
    expect(user).toMatchObject({ emailVerified: true, isSuperadmin: false, status: "active" });
    const [account] = await db.select().from(accounts).where(eq(accounts.userId, user.id));
    expect(account).toMatchObject({ providerId: "google", accountId: "g-1", password: null });
    expect(await db.select().from(sessions)).toHaveLength(1);
  });

  it("si ya existe una cuenta con ese email verificado, usa la misma cuenta", async () => {
    const withPassword = createTestAuth(db);
    await authRequest(withPassword.auth, "/sign-up/email", {
      name: "Ana",
      email: "ana@ejemplo.com",
      password: "una-clave-larga-123",
    });
    await authRequest(withPassword.auth, "/email-otp/verify-email", {
      email: "ana@ejemplo.com",
      otp: withPassword.lastOtp("ana@ejemplo.com"),
    });
    const [original] = await db.select().from(users).where(eq(users.email, "ana@ejemplo.com"));

    const t = createTestAuth(db, {
      googleOverride: fakeGoogle({
        sub: "g-2",
        email: "ana@ejemplo.com",
        name: "Ana G",
        emailVerified: true,
      }),
    });
    const response = await googleSignIn(t);
    expect(response.status).toBe(200);

    expect(await db.select().from(users)).toHaveLength(1);
    const linked = await db.select().from(accounts).where(eq(accounts.userId, original.id));
    expect(linked.map((a) => a.providerId).sort()).toEqual(["credential", "google"]);
  });

  it("entrar con Google usando el email de un integrante del personal da solo una cuenta de cliente", async () => {
    const t = createTestAuth(db, {
      googleOverride: fakeGoogle({
        sub: "g-3",
        email: "empleado@ejemplo.com",
        name: "Emp",
        emailVerified: true,
      }),
    });
    await googleSignIn(t);
    const [user] = await db.select().from(users).where(eq(users.email, "empleado@ejemplo.com"));
    expect(user.isSuperadmin).toBe(false);
  });
});

describe("seguridad: toma de cuenta por registro previo (pre-hijacking)", () => {
  it("si alguien se registró con el email de otra persona (sin verificarlo), NO puede entrar con su contraseña aunque esa persona entre después con Google", async () => {
    const attacker = createTestAuth(db);
    await authRequest(attacker.auth, "/sign-up/email", {
      name: "Intruso",
      email: "victima@ejemplo.com",
      password: "clave-del-intruso-123",
    });
    // El intruso nunca verificó el email (no tiene el código).
    const victim = createTestAuth(db, {
      googleOverride: fakeGoogle({
        sub: "g-victima",
        email: "victima@ejemplo.com",
        name: "Víctima",
        emailVerified: true,
      }),
    });
    // La librería no enlaza Google a una cuenta sin verificar: nada se toma, ni se hereda la contraseña del intruso.
    expect((await googleSignIn(victim)).status).toBe(401);
    const attempt = await authRequest(victim.auth, "/sign-in/email", {
      email: "victima@ejemplo.com",
      password: "clave-del-intruso-123",
    });
    expect(attempt.status).toBe(403);
    expect(await db.select().from(sessions)).toHaveLength(0);
  });

  it("las cuentas sin verificar se borran pasada una hora: el intruso no puede 'ocupar' el email de otra persona para impedirle entrar con Google", async () => {
    const attacker = createTestAuth(db);
    await authRequest(attacker.auth, "/sign-up/email", {
      name: "Intruso",
      email: "victima@ejemplo.com",
      password: "clave-del-intruso-123",
    });
    const { cleanupUnverifiedUsers } = await import("../../src/core/auth/cleanup");

    // Antes de la hora, se conserva (el código de verificación vale 10 minutos).
    expect(await cleanupUnverifiedUsers(db, new Date(Date.now() + 30 * 60_000))).toBe(0);
    expect(await db.select().from(users)).toHaveLength(1);
    // Pasada la hora, se borra con todo lo suyo.
    expect(await cleanupUnverifiedUsers(db, new Date(Date.now() + 61 * 60_000))).toBe(1);
    expect(await db.select().from(users)).toHaveLength(0);
    expect(await db.select().from(accounts)).toHaveLength(0);
    expect(await db.select().from(verifications)).toHaveLength(0);

    const victim = createTestAuth(db, {
      googleOverride: fakeGoogle({
        sub: "g-victima",
        email: "victima@ejemplo.com",
        name: "Víctima",
        emailVerified: true,
      }),
    });
    expect((await googleSignIn(victim)).status).toBe(200);
  });

  it("la limpieza NO toca cuentas verificadas, ni al superadmin, ni a una persona del personal", async () => {
    const { cleanupUnverifiedUsers } = await import("../../src/core/auth/cleanup");
    const { ensureSuperadmin } = await import("../../src/core/auth");
    const { staffMembers, roles } = await import("../../src/core/db/schema");
    const { newId } = await import("../../src/core/ids");
    await ensureSuperadmin(db, {
      SUPERADMIN_EMAIL: "root@ejemplo.com",
      SUPERADMIN_PASSWORD: "clave-inicial-del-superadmin",
    });
    const t = createTestAuth(db);
    await authRequest(t.auth, "/sign-up/email", {
      name: "Ana",
      email: "ana@ejemplo.com",
      password: "una-clave-larga-123",
    });
    await authRequest(t.auth, "/email-otp/verify-email", {
      email: "ana@ejemplo.com",
      otp: t.lastOtp("ana@ejemplo.com"),
    });
    // Una persona del personal cuyo usuario figura sin verificar.
    const staffUser = newId();
    await db.insert(users).values({
      id: staffUser,
      name: "Staff",
      email: "staff@ejemplo.com",
      emailVerified: false,
      createdAt: new Date(0),
      updatedAt: new Date(0),
    });
    const [role] = await db.select({ id: roles.id }).from(roles).limit(1);
    await db
      .insert(staffMembers)
      .values({ id: newId(), userId: staffUser, firstName: "S", lastName: "T", roleId: role.id });

    expect(await cleanupUnverifiedUsers(db, new Date(Date.now() + 24 * 3_600_000))).toBe(0);
    expect(await db.select().from(users)).toHaveLength(3);
  });
});
