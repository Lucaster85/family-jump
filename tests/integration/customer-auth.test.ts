import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { accounts, sessions, users, verifications } from "../../src/core/db/schema";
import { isId } from "../../src/core/ids";
import { authRequest, createTestAuth } from "../helpers/auth";
import { createTestDb, truncateAll } from "../helpers/db";

const testDb = createTestDb();
const { db } = testDb;
const PASSWORD = "una-clave-larga-123";

beforeEach(async () => {
  await truncateAll(testDb);
});
afterAll(async () => {
  await testDb.pool.end();
});

async function signUp(t: ReturnType<typeof createTestAuth>, email = "ana@ejemplo.com") {
  return authRequest(t.auth, "/sign-up/email", { name: "Ana", email, password: PASSWORD });
}

describe("alta de un cliente con email", () => {
  it("crea la cuenta sin verificar, con ULID, y envía un código de 6 dígitos", async () => {
    const t = createTestAuth(db);
    const response = await signUp(t);
    expect(response.status).toBe(200);

    const [user] = await db.select().from(users).where(eq(users.email, "ana@ejemplo.com"));
    expect(isId(user.id)).toBe(true);
    expect(user).toMatchObject({ emailVerified: false, isSuperadmin: false, status: "active" });
    expect(t.lastOtp("ana@ejemplo.com")).toMatch(/^\d{6}$/);
  });

  it("hasta verificar el email la cuenta no puede ingresar", async () => {
    const t = createTestAuth(db);
    await signUp(t);
    const response = await authRequest(t.auth, "/sign-in/email", {
      email: "ana@ejemplo.com",
      password: PASSWORD,
    });
    expect(response.status).toBe(403);
    expect(await db.select().from(sessions)).toHaveLength(0);
  });

  it("con el código correcto verifica el email y abre la sesión", async () => {
    const t = createTestAuth(db);
    await signUp(t);
    const response = await authRequest(t.auth, "/email-otp/verify-email", {
      email: "ana@ejemplo.com",
      otp: t.lastOtp("ana@ejemplo.com"),
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toContain("fj.session_token");

    const [user] = await db.select().from(users).where(eq(users.email, "ana@ejemplo.com"));
    expect(user.emailVerified).toBe(true);
    expect(await db.select().from(sessions)).toHaveLength(1);
  });

  it("con un código incorrecto no verifica", async () => {
    const t = createTestAuth(db);
    await signUp(t);
    const good = t.lastOtp("ana@ejemplo.com");
    const wrong = good === "000000" ? "111111" : "000000";
    const response = await authRequest(t.auth, "/email-otp/verify-email", {
      email: "ana@ejemplo.com",
      otp: wrong,
    });
    expect(response.status).toBe(400);
    const [user] = await db.select().from(users).where(eq(users.email, "ana@ejemplo.com"));
    expect(user.emailVerified).toBe(false);
  });

  it("un código vencido no sirve", async () => {
    const t = createTestAuth(db);
    await signUp(t);
    const otp = t.lastOtp("ana@ejemplo.com");
    await db.update(verifications).set({ expiresAt: new Date(Date.now() - 60_000) });
    const response = await authRequest(t.auth, "/email-otp/verify-email", {
      email: "ana@ejemplo.com",
      otp,
    });
    expect(response.status).toBe(400);
    const [user] = await db.select().from(users).where(eq(users.email, "ana@ejemplo.com"));
    expect(user.emailVerified).toBe(false);
  });

  it("agotados los 5 intentos, ni el código correcto sirve", async () => {
    const t = createTestAuth(db);
    await signUp(t);
    const good = t.lastOtp("ana@ejemplo.com");
    const wrong = good === "000000" ? "111111" : "000000";
    for (let attempt = 0; attempt < 6; attempt++) {
      await authRequest(t.auth, "/email-otp/verify-email", {
        email: "ana@ejemplo.com",
        otp: wrong,
      });
    }
    const response = await authRequest(t.auth, "/email-otp/verify-email", {
      email: "ana@ejemplo.com",
      otp: good,
    });
    expect(response.status).toBe(400);
    const [user] = await db.select().from(users).where(eq(users.email, "ana@ejemplo.com"));
    expect(user.emailVerified).toBe(false);
  });

  it("la contraseña tiene que tener al menos 10 caracteres", async () => {
    const t = createTestAuth(db);
    const response = await authRequest(t.auth, "/sign-up/email", {
      name: "Ana",
      email: "ana@ejemplo.com",
      password: "corta123",
    });
    expect(response.status).toBe(400);
    expect(await db.select().from(users)).toHaveLength(0);
  });

  it("la contraseña se guarda con hash, nunca en claro", async () => {
    const t = createTestAuth(db);
    await signUp(t);
    const [account] = await db.select().from(accounts);
    expect(account.providerId).toBe("credential");
    expect(account.password).toBeTruthy();
    expect(account.password).not.toContain(PASSWORD);
  });

  it("isSuperadmin y status no se pueden fijar desde el formulario", async () => {
    const t = createTestAuth(db);
    const response = await authRequest(t.auth, "/sign-up/email", {
      name: "Intruso",
      email: "intruso@ejemplo.com",
      password: PASSWORD,
      isSuperadmin: true,
      status: "active",
    });
    // La librería rechaza el campo o lo ignora: en ningún caso queda superadmin.
    const rows = await db.select().from(users).where(eq(users.email, "intruso@ejemplo.com"));
    expect(rows.every((row) => row.isSuperadmin === false)).toBe(true);
    expect([200, 400, 422]).toContain(response.status);
  });
});

describe("ingreso con email y contraseña", () => {
  async function verifiedUser(t: ReturnType<typeof createTestAuth>) {
    await signUp(t);
    await authRequest(t.auth, "/email-otp/verify-email", {
      email: "ana@ejemplo.com",
      otp: t.lastOtp("ana@ejemplo.com"),
    });
    await db.delete(sessions);
  }

  it("ingresa con la contraseña correcta y abre sesión", async () => {
    const t = createTestAuth(db);
    await verifiedUser(t);
    const response = await authRequest(t.auth, "/sign-in/email", {
      email: "ana@ejemplo.com",
      password: PASSWORD,
    });
    expect(response.status).toBe(200);
    expect(await db.select().from(sessions)).toHaveLength(1);
  });

  it("no ingresa con una contraseña incorrecta", async () => {
    const t = createTestAuth(db);
    await verifiedUser(t);
    const response = await authRequest(t.auth, "/sign-in/email", {
      email: "ana@ejemplo.com",
      password: "otra-clave-larga",
    });
    expect(response.status).toBe(401);
    expect(await db.select().from(sessions)).toHaveLength(0);
  });

  it("una cuenta deshabilitada no puede abrir sesión", async () => {
    const t = createTestAuth(db);
    await verifiedUser(t);
    await db.update(users).set({ status: "disabled" });
    const response = await authRequest(t.auth, "/sign-in/email", {
      email: "ana@ejemplo.com",
      password: PASSWORD,
    });
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(await db.select().from(sessions)).toHaveLength(0);
  });
});

describe("recuperar la contraseña", () => {
  it("el mensaje es el mismo exista o no la cuenta", async () => {
    const t = createTestAuth(db);
    await signUp(t);
    await authRequest(t.auth, "/email-otp/verify-email", {
      email: "ana@ejemplo.com",
      otp: t.lastOtp("ana@ejemplo.com"),
    });

    const known = await authRequest(t.auth, "/email-otp/request-password-reset", {
      email: "ana@ejemplo.com",
    });
    const unknown = await authRequest(t.auth, "/email-otp/request-password-reset", {
      email: "nadie@ejemplo.com",
    });
    expect(known.status).toBe(unknown.status);
    expect(await known.json()).toEqual(await unknown.json());
    expect(t.otps.some((o) => o.email === "nadie@ejemplo.com")).toBe(false);
  });

  it("con el código se elige una contraseña nueva y la vieja deja de servir", async () => {
    const t = createTestAuth(db);
    await signUp(t);
    await authRequest(t.auth, "/email-otp/verify-email", {
      email: "ana@ejemplo.com",
      otp: t.lastOtp("ana@ejemplo.com"),
    });
    await authRequest(t.auth, "/email-otp/request-password-reset", { email: "ana@ejemplo.com" });
    const otp = t.lastOtp("ana@ejemplo.com", "forget-password");

    const reset = await authRequest(t.auth, "/email-otp/reset-password", {
      email: "ana@ejemplo.com",
      otp,
      password: "la-clave-nueva-456",
    });
    expect(reset.status).toBe(200);

    const oldLogin = await authRequest(t.auth, "/sign-in/email", {
      email: "ana@ejemplo.com",
      password: PASSWORD,
    });
    const newLogin = await authRequest(t.auth, "/sign-in/email", {
      email: "ana@ejemplo.com",
      password: "la-clave-nueva-456",
    });
    expect(oldLogin.status).toBe(401);
    expect(newLogin.status).toBe(200);
  });

  it("un código incorrecto no cambia la contraseña", async () => {
    const t = createTestAuth(db);
    await signUp(t);
    await authRequest(t.auth, "/email-otp/verify-email", {
      email: "ana@ejemplo.com",
      otp: t.lastOtp("ana@ejemplo.com"),
    });
    await authRequest(t.auth, "/email-otp/request-password-reset", { email: "ana@ejemplo.com" });
    const good = t.lastOtp("ana@ejemplo.com", "forget-password");
    const wrong = good === "000000" ? "111111" : "000000";
    const reset = await authRequest(t.auth, "/email-otp/reset-password", {
      email: "ana@ejemplo.com",
      otp: wrong,
      password: "la-clave-nueva-456",
    });
    expect(reset.status).toBe(400);
    const login = await authRequest(t.auth, "/sign-in/email", {
      email: "ana@ejemplo.com",
      password: PASSWORD,
    });
    expect(login.status).toBe(200);
  });
});

describe("sin servicio de email en producción", () => {
  it("el alta con email, el ingreso y la recuperación no se ofrecen", async () => {
    const t = createTestAuth(db, { env: { APP_ENV: "production", EMAIL_PROVIDER: "none" } });
    for (const [path, body] of [
      ["/sign-up/email", { name: "Ana", email: "ana@ejemplo.com", password: PASSWORD }],
      ["/sign-in/email", { email: "ana@ejemplo.com", password: PASSWORD }],
      ["/email-otp/request-password-reset", { email: "ana@ejemplo.com" }],
      ["/email-otp/verify-email", { email: "ana@ejemplo.com", otp: "123456" }],
    ] as const) {
      const response = await authRequest(t.auth, path, body);
      expect(response.status, path).toBe(404);
    }
    expect(await db.select().from(users)).toHaveLength(0);
  });

  it("con un proveedor de email real vuelven a ofrecerse", async () => {
    const t = createTestAuth(db, { env: { APP_ENV: "production", EMAIL_PROVIDER: "resend" } });
    const response = await signUp(t);
    expect(response.status).toBe(200);
  });

  it("las rutas sin uso están bloqueadas siempre", async () => {
    const t = createTestAuth(db);
    const response = await authRequest(t.auth, "/sign-in/email-otp", {
      email: "nuevo@ejemplo.com",
      otp: "123456",
    });
    expect(response.status).toBe(404);
    expect(await db.select().from(users)).toHaveLength(0);
  });
});

describe("límite de pedidos en los flujos de ingreso (P10)", () => {
  const forIp = (ip: string) => ({ headers: { "x-forwarded-for": ip } });

  it("el ingreso se limita a 10 intentos cada 15 minutos por IP", async () => {
    const t = createTestAuth(db, { rateLimited: true });
    const statuses: number[] = [];
    for (let n = 0; n < 11; n++) {
      const email = `intento${n}@ejemplo.com`;
      const response = await authRequest(
        t.auth,
        "/sign-in/email",
        { email, password: "cualquier-clave-1" },
        forIp("203.0.113.50"),
      );
      statuses.push(response.status);
    }
    expect(statuses.slice(0, 10).every((s) => s !== 429)).toBe(true);
    expect(statuses[10]).toBe(429);
  });

  it("el ingreso también se limita por email, aunque cambie la IP", async () => {
    const t = createTestAuth(db, { rateLimited: true });
    const statuses: number[] = [];
    for (let n = 0; n < 11; n++) {
      const response = await authRequest(
        t.auth,
        "/sign-in/email",
        { email: "victima@ejemplo.com", password: "cualquier-clave-1" },
        forIp(`198.51.100.${n}`),
      );
      statuses.push(response.status);
    }
    expect(statuses[10]).toBe(429);
  });

  it("el alta de cuenta se limita a 5 por hora por IP", async () => {
    const t = createTestAuth(db, { rateLimited: true });
    const statuses: number[] = [];
    for (let n = 0; n < 6; n++) {
      const response = await authRequest(
        t.auth,
        "/sign-up/email",
        { name: "Ana", email: `alta${n}@ejemplo.com`, password: PASSWORD },
        forIp("203.0.113.60"),
      );
      statuses.push(response.status);
    }
    expect(statuses.slice(0, 5)).toEqual([200, 200, 200, 200, 200]);
    expect(statuses[5]).toBe(429);
    expect(await db.select().from(users)).toHaveLength(5);
  });

  it("la recuperación de contraseña se limita a 3 por hora por email", async () => {
    const t = createTestAuth(db, { rateLimited: true });
    const statuses: number[] = [];
    for (let n = 0; n < 4; n++) {
      const response = await authRequest(
        t.auth,
        "/email-otp/request-password-reset",
        { email: "ana@ejemplo.com" },
        forIp(`192.0.2.${n}`),
      );
      statuses.push(response.status);
    }
    expect(statuses.slice(0, 3).every((s) => s !== 429)).toBe(true);
    expect(statuses[3]).toBe(429);
  });
});

describe("seguridad: no se puede usar la app para mandar correo a otras personas (P20)", () => {
  it("los pedidos de código de recuperación se limitan también por IP (20 por hora), no solo por email", async () => {
    const t = createTestAuth(db, { rateLimited: true });
    const statuses: number[] = [];
    for (let n = 0; n < 21; n++) {
      const response = await authRequest(
        t.auth,
        "/email-otp/request-password-reset",
        { email: `victima${n}@ejemplo.com` },
        { headers: { "x-forwarded-for": "203.0.113.77" } },
      );
      statuses.push(response.status);
    }
    expect(statuses.slice(0, 20).every((s) => s !== 429)).toBe(true);
    expect(statuses[20]).toBe(429);
  });

  it("el límite por IP no se evita inventando direcciones por delante en x-forwarded-for", async () => {
    const t = createTestAuth(db, { rateLimited: true });
    const statuses: number[] = [];
    for (let n = 0; n < 6; n++) {
      // Cada pedido manda una IP falsa distinta por delante; el proxy agrega la verdadera al final.
      const response = await authRequest(
        t.auth,
        "/sign-up/email",
        { name: "Ana", email: `fake${n}@ejemplo.com`, password: PASSWORD },
        { headers: { "x-forwarded-for": `10.9.8.${n}, 203.0.113.88` } },
      );
      statuses.push(response.status);
    }
    expect(statuses.slice(0, 5)).toEqual([200, 200, 200, 200, 200]);
    expect(statuses[5]).toBe(429);
  });
});
