import { eq } from "drizzle-orm";
import { verifyPassword } from "better-auth/crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { ensureSuperadmin } from "../../src/core/auth";
import { accounts, users } from "../../src/core/db/schema";
import { newId } from "../../src/core/ids";
import { createTestDb, truncateAll } from "../helpers/db";

const testDb = createTestDb();
const { db } = testDb;
const env = {
  SUPERADMIN_EMAIL: "Admin@Ejemplo.com",
  SUPERADMIN_PASSWORD: "clave-del-superadmin-1",
};

beforeEach(async () => {
  await truncateAll(testDb);
});
afterAll(async () => {
  await testDb.pool.end();
});

describe("superadmin", () => {
  it("se crea con las variables de entorno, verificado y con su contraseña con hash", async () => {
    const result = await ensureSuperadmin(db, env);
    expect(result.status).toBe("created");

    const [user] = await db.select().from(users);
    expect(user).toMatchObject({
      email: "admin@ejemplo.com",
      isSuperadmin: true,
      emailVerified: true,
      status: "active",
    });
    const [account] = await db.select().from(accounts).where(eq(accounts.userId, user.id));
    expect(account.providerId).toBe("credential");
    expect(account.password).not.toContain(env.SUPERADMIN_PASSWORD);
    expect(
      await verifyPassword({ hash: account.password!, password: env.SUPERADMIN_PASSWORD }),
    ).toBe(true);
  });

  it("se crea una sola vez, aunque arranque varias veces", async () => {
    await ensureSuperadmin(db, env);
    expect((await ensureSuperadmin(db, env)).status).toBe("exists");
    expect((await ensureSuperadmin(db, env)).status).toBe("exists");
    expect(await db.select().from(users)).toHaveLength(1);
  });

  it("cambiar la variable después no cambia su contraseña ni su email", async () => {
    await ensureSuperadmin(db, env);
    const [before] = await db.select().from(accounts);

    const result = await ensureSuperadmin(db, {
      SUPERADMIN_EMAIL: "otro@ejemplo.com",
      SUPERADMIN_PASSWORD: "otra-clave-muy-distinta",
    });
    expect(result.status).toBe("exists");
    const [after] = await db.select().from(accounts);
    expect(after.password).toBe(before.password);
    expect((await db.select().from(users))[0].email).toBe("admin@ejemplo.com");
  });

  it("no hace nada si las variables no están configuradas", async () => {
    expect((await ensureSuperadmin(db, {})).status).toBe("not-configured");
    expect((await ensureSuperadmin(db, { SUPERADMIN_EMAIL: "a@b.com" })).status).toBe(
      "not-configured",
    );
    expect(await db.select().from(users)).toHaveLength(0);
  });

  it("no acepta una contraseña de menos de 10 caracteres", async () => {
    const result = await ensureSuperadmin(db, {
      SUPERADMIN_EMAIL: "a@b.com",
      SUPERADMIN_PASSWORD: "corta",
    });
    expect(result.status).toBe("weak-password");
    expect(await db.select().from(users)).toHaveLength(0);
  });

  it("si ya hay una cuenta de cliente con ese email, NO la convierte en superadmin", async () => {
    const now = new Date();
    await db.insert(users).values({
      id: newId(),
      name: "Cliente",
      email: "admin@ejemplo.com",
      emailVerified: true,
      createdAt: now,
      updatedAt: now,
    });
    expect((await ensureSuperadmin(db, env)).status).toBe("email-taken");
    const [user] = await db.select().from(users);
    expect(user.isSuperadmin).toBe(false);
    expect(await db.select().from(accounts)).toHaveLength(0);
  });
});
