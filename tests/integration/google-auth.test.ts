import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { accounts, sessions, users } from "../../src/core/db/schema";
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
