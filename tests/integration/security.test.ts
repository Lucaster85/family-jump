import { eq } from "drizzle-orm";
import { z } from "zod";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import { currentActorId, runAs } from "../../src/core/db/actor";
import { auditColumns, primaryKeyColumn } from "../../src/core/db/columns";
import { settings, idempotencyKeys, jobs, rateLimitCounters } from "../../src/core/db/schema";
import { withTransaction } from "../../src/core/db/transaction";
import { enqueue } from "../../src/core/jobs";
import { newId } from "../../src/core/ids";
import { RATE_LIMITS, rateLimit, rateLimitKey } from "../../src/core/rate-limit";
import { defineAction } from "../../src/modules/_shared/action";
import { ActionError } from "../../src/modules/_shared/errors";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import { createTestDb, truncateAll } from "../helpers/db";

const testDb = createTestDb();
const { db } = testDb;

const STAFF_ID = newId();
const USER_ID = newId();
const LOC_A = newId();

let staffSession: StaffSession | null = null;
let customerSession: { userId: string } | null = null;
let permissions = new Map<string, number | null>();
let modulesOn: string[] = [];
let clientIp = "203.0.113.7";

function useRuntime() {
  setActionRuntime({
    getDb: () => db,
    getStaffSession: async () => staffSession,
    getCustomerSession: async () => customerSession,
    getAuthContext: (session): AuthContext => ({
      session,
      getPermissions: async () => permissions,
      isModuleEnabled: async (module) => modulesOn.includes(module),
    }),
    getClientIp: async () => clientIp,
  });
}

function staff(overrides: Partial<StaffSession> = {}): StaffSession {
  return {
    staffMemberId: STAFF_ID,
    userId: USER_ID,
    isSuperadmin: false,
    method: "password",
    locationIds: [LOC_A],
    ...overrides,
  };
}

beforeEach(async () => {
  await truncateAll(testDb);
  useRuntime();
  staffSession = staff();
  customerSession = null;
  permissions = new Map([["settings.manage", null]]);
  modulesOn = [];
  clientIp = "203.0.113.7";
});
afterAll(async () => {
  setActionRuntime();
  await testDb.pool.end();
});

/** Acción de ejemplo que escribe una fila de configuración. */
const saveNote = defineAction({
  name: "test.saveNote",
  access: { kind: "staff", permission: "settings.manage" },
  input: z.object({ text: z.string().min(1).max(20) }),
  handler: async ({ text }, { db: executor }) => {
    await executor
      .insert(settings)
      .values({ id: newId(), scope: "business", key: `note-${newId()}`, value: { text } });
    return { saved: text };
  },
});

describe("defineAction: acceso", () => {
  it("sin sesión del personal devuelve 'no autorizado' y no ejecuta nada", async () => {
    staffSession = null;
    const result = await saveNote({ text: "hola" });
    expect(result).toMatchObject({ ok: false, code: "unauthorized" });
    expect(await db.select().from(settings)).toHaveLength(0);
  });

  it("sin el permiso devuelve 'no autorizado' y no ejecuta nada", async () => {
    permissions = new Map();
    expect(await saveNote({ text: "hola" })).toMatchObject({ ok: false, code: "unauthorized" });
    expect(await db.select().from(settings)).toHaveLength(0);
  });

  it("con PIN, donde el permiso no lo admite, devuelve 'no autorizado'", async () => {
    staffSession = staff({ method: "pin", userId: null });
    expect(await saveNote({ text: "hola" })).toMatchObject({ ok: false, code: "unauthorized" });
    expect(await db.select().from(settings)).toHaveLength(0);
  });

  it("con el módulo apagado devuelve 'no autorizado'", async () => {
    // Un permiso con módulo se agrega solo para esta prueba.
    const { PERMISSIONS } = await import("../../src/core/auth/permissions");
    (PERMISSIONS as Record<string, unknown>)["test.module"] = {
      group: "P",
      name: "x",
      description: "x",
      module: "bookings",
      hasValue: false,
      allowsPin: true,
      defaultRoles: [],
    };
    try {
      const action = defineAction({
        name: "test.module",
        access: { kind: "staff", permission: "test.module" as never },
        input: z.object({}),
        handler: async () => "ok",
      });
      permissions = new Map([["test.module", null]]);
      expect(await action({})).toMatchObject({ ok: false, code: "unauthorized" });
      modulesOn = ["bookings"];
      expect(await action({})).toEqual({ ok: true, data: "ok" });
    } finally {
      delete (PERMISSIONS as Record<string, unknown>)["test.module"];
    }
  });

  it("con permiso y sesión, ejecuta y devuelve los datos", async () => {
    expect(await saveNote({ text: "hola" })).toEqual({ ok: true, data: { saved: "hola" } });
  });

  it("una acción de cliente exige sesión de cliente", async () => {
    const action = defineAction({
      name: "test.customer",
      access: { kind: "customer" },
      input: z.object({}),
      handler: async (_i, { actorId }) => actorId,
    });
    expect(await action({})).toMatchObject({ ok: false, code: "unauthorized" });
    customerSession = { userId: USER_ID };
    expect(await action({})).toEqual({ ok: true, data: USER_ID });
  });

  it("una acción de sede solo la ejecuta quien trabaja en esa sede", async () => {
    const action = defineAction({
      name: "test.location",
      access: {
        kind: "staff",
        permission: "settings.manage",
        locationId: (input: { locationId: string }) => input.locationId,
      },
      input: z.object({ locationId: z.string() }),
      handler: async () => "ok",
    });
    expect(await action({ locationId: LOC_A })).toEqual({ ok: true, data: "ok" });
    expect(await action({ locationId: newId() })).toMatchObject({
      ok: false,
      code: "unauthorized",
    });
  });
});

describe("defineAction: entrada y errores", () => {
  it("una entrada inválida no llega a la función y devuelve los errores por campo", async () => {
    const result = await saveNote({ text: "" });
    expect(result).toMatchObject({
      ok: false,
      code: "invalid_input",
      message: "Revisá los datos ingresados.",
    });
    expect((result as { fieldErrors: Record<string, string[]> }).fieldErrors.text).toBeDefined();
    expect(await db.select().from(settings)).toHaveLength(0);
  });

  it("un error esperado muestra su mensaje en español", async () => {
    const action = defineAction({
      name: "test.expected",
      access: { kind: "customer" },
      input: z.object({}),
      handler: async () => {
        throw new ActionError("sin_cupo", "No quedan lugares en esa franja.");
      },
    });
    customerSession = { userId: USER_ID };
    expect(await action({})).toEqual({
      ok: false,
      code: "sin_cupo",
      message: "No quedan lugares en esa franja.",
    });
  });

  it("un error inesperado nunca filtra datos internos ni el rastro de pila", async () => {
    const action = defineAction({
      name: "test.boom",
      access: { kind: "customer" },
      input: z.object({}),
      handler: async () => {
        throw new Error("SELECT * FROM users falló en /srv/app/secreto.ts:42");
      },
    });
    customerSession = { userId: USER_ID };
    const result = await action({});
    expect(result).toEqual({
      ok: false,
      code: "internal",
      message: "Ocurrió un error inesperado. Probá de nuevo.",
    });
    expect(JSON.stringify(result)).not.toContain("secreto");
  });

  it("una acción pública tiene que declarar su límite de pedidos", () => {
    expect(() =>
      defineAction({
        name: "test.pub",
        access: { kind: "public" },
        input: z.object({}),
        handler: async () => 1,
      }),
    ).toThrow(/límite/);
  });

  it("una acción idempotente tiene que ser transaccional", () => {
    expect(() =>
      defineAction({
        name: "test.idem",
        access: { kind: "customer" },
        input: z.object({}),
        idempotent: true,
        handler: async () => 1,
      }),
    ).toThrow(/transaccional/);
  });
});

describe("defineAction: quién actúa (created_by y updated_by)", () => {
  const touch = defineAction({
    name: "test.touch",
    access: { kind: "staff", permission: "settings.manage" },
    input: z.object({ key: z.string(), value: z.string() }),
    handler: async ({ key, value }, { db: executor }) => {
      // La acción NO escribe created_by ni updated_by: lo completa la capa de datos.
      await executor
        .insert(settings)
        .values({ id: newId(), scope: "business", key, value })
        .onDuplicateKeyUpdate({
          set: { value, updatedBy: currentActorId(), updatedAt: new Date() },
        });
    },
  });

  it("una fila creada desde una acción queda con quien la creó (personal)", async () => {
    await touch({ key: "k1", value: "a" });
    const [row] = await db.select().from(settings).where(eq(settings.key, "k1"));
    expect(row).toMatchObject({ createdBy: STAFF_ID, updatedBy: STAFF_ID });
  });

  it("para el superadmin queda su usuario, y para un cliente, su usuario", async () => {
    staffSession = staff({
      staffMemberId: null,
      userId: USER_ID,
      isSuperadmin: true,
      locationIds: [],
    });
    await touch({ key: "k2", value: "a" });
    const [row] = await db.select().from(settings).where(eq(settings.key, "k2"));
    expect(row).toMatchObject({ createdBy: USER_ID, updatedBy: USER_ID });

    const customer = defineAction({
      name: "test.custwrite",
      access: { kind: "customer" },
      input: z.object({}),
      handler: async (_i, { db: executor }) => {
        await executor
          .insert(settings)
          .values({ id: newId(), scope: "business", key: "k3", value: 1 });
      },
    });
    customerSession = { userId: newId() };
    await customer({});
    const [crow] = await db.select().from(settings).where(eq(settings.key, "k3"));
    expect(crow.createdBy).toBe(customerSession.userId);
  });

  it("una fila modificada por otra persona actualiza updated_by y conserva created_by", async () => {
    await touch({ key: "k4", value: "a" });
    const other = newId();
    staffSession = staff({ staffMemberId: other });
    await runAs(other, async () => {
      await db.update(settings).set({ value: "b" }).where(eq(settings.key, "k4"));
    });
    const [row] = await db.select().from(settings).where(eq(settings.key, "k4"));
    expect(row).toMatchObject({ createdBy: STAFF_ID, updatedBy: other });
  });

  it("una fila creada fuera de una acción (una tarea) queda sin autor", async () => {
    expect(currentActorId()).toBeNull();
    await db.insert(settings).values({ id: newId(), scope: "business", key: "k5", value: 1 });
    const [row] = await db.select().from(settings).where(eq(settings.key, "k5"));
    expect(row.createdBy).toBeNull();
    expect(row.updatedBy).toBeNull();
  });

  it("las columnas de auditoría se definen una sola vez para todas las tablas", () => {
    expect(Object.keys(auditColumns())).toEqual([
      "createdAt",
      "updatedAt",
      "createdBy",
      "updatedBy",
    ]);
    expect(primaryKeyColumn).toBeTypeOf("function");
  });
});

describe("transacciones (D16)", () => {
  const failingMidway = defineAction({
    name: "test.midway",
    access: { kind: "staff", permission: "settings.manage" },
    input: z.object({}),
    transactional: true,
    handler: async (_input, { db: tx }) => {
      await tx.insert(settings).values({ id: newId(), scope: "business", key: "mitad", value: 1 });
      await enqueue(tx, "test.efecto", {});
      throw new ActionError("corte", "Se cortó a propósito.");
    },
  });

  it("una acción transaccional que falla a la mitad no deja nada escrito, ni tareas encoladas", async () => {
    expect(await failingMidway({})).toMatchObject({ ok: false, code: "corte" });
    expect(await db.select().from(settings)).toHaveLength(0);
    expect(await db.select().from(jobs)).toHaveLength(0);
  });

  it("si todo sale bien, confirma las escrituras y las tareas juntas", async () => {
    const action = defineAction({
      name: "test.complete",
      access: { kind: "staff", permission: "settings.manage" },
      input: z.object({}),
      transactional: true,
      handler: async (_input, { db: tx }) => {
        await tx
          .insert(settings)
          .values({ id: newId(), scope: "business", key: "completa", value: 1 });
        await enqueue(tx, "test.efecto", {});
      },
    });
    expect(await action({})).toMatchObject({ ok: true });
    expect(await db.select().from(settings)).toHaveLength(1);
    expect(await db.select().from(jobs)).toHaveLength(1);
  });

  it("withTransaction reintenta ante un bloqueo cruzado, hasta tres veces", async () => {
    let attempts = 0;
    const result = await withTransaction(
      async (tx) => {
        attempts += 1;
        await tx.insert(settings).values({
          id: newId(),
          scope: "business",
          key: `reintento-${attempts}`,
          value: attempts,
        });
        if (attempts < 3) throw Object.assign(new Error("Deadlock found"), { errno: 1213 });
        return "listo";
      },
      { db },
    );
    expect(result).toBe("listo");
    expect(attempts).toBe(3);
    // Los intentos fallidos se deshicieron: solo queda la fila del intento que salió bien.
    expect((await db.select().from(settings)).map((row) => row.key)).toEqual(["reintento-3"]);
  });

  it("withTransaction se rinde al tercer bloqueo y no reintenta otros errores", async () => {
    let deadlocks = 0;
    await expect(
      withTransaction(
        async () => {
          deadlocks += 1;
          throw Object.assign(new Error("Deadlock found"), { errno: 1213 });
        },
        { db },
      ),
    ).rejects.toThrow("Deadlock");
    expect(deadlocks).toBe(3);

    let others = 0;
    await expect(
      withTransaction(
        async () => {
          others += 1;
          throw new Error("otro error");
        },
        { db },
      ),
    ).rejects.toThrow("otro error");
    expect(others).toBe(1);
  });

  it("detecta el bloqueo cruzado aunque venga envuelto en otro error (cause)", async () => {
    let attempts = 0;
    await withTransaction(
      async () => {
        attempts += 1;
        if (attempts < 2)
          throw new Error("Failed query", {
            cause: Object.assign(new Error("Deadlock"), { errno: 1213 }),
          });
      },
      { db },
    );
    expect(attempts).toBe(2);
  });
});

describe("doble envío (D16)", () => {
  let executions = 0;
  const pay = defineAction({
    name: "test.pay",
    access: { kind: "staff", permission: "settings.manage" },
    input: z.object({ amount: z.string() }),
    transactional: true,
    idempotent: true,
    handler: async ({ amount }, { db: tx }) => {
      executions += 1;
      await tx
        .insert(settings)
        .values({ id: newId(), scope: "business", key: `pago-${executions}`, value: amount });
      return { receipt: executions };
    },
  });

  beforeEach(() => {
    executions = 0;
  });

  it("enviar dos veces el mismo formulario ejecuta una sola vez y devuelve el mismo resultado", async () => {
    const first = await pay({ amount: "10.00" }, { idempotencyKey: "clave-1" });
    const second = await pay({ amount: "10.00" }, { idempotencyKey: "clave-1" });
    expect(first).toEqual({ ok: true, data: { receipt: 1 } });
    expect(second).toEqual({ ok: true, data: { receipt: 1 } });
    expect(executions).toBe(1);
    expect(await db.select().from(settings)).toHaveLength(1);
  });

  it("dos envíos simultáneos con la misma clave ejecutan una sola vez", async () => {
    const results = await Promise.all([
      pay({ amount: "10.00" }, { idempotencyKey: "clave-2" }),
      pay({ amount: "10.00" }, { idempotencyKey: "clave-2" }),
    ]);
    expect(results.every((r) => r.ok)).toBe(true);
    expect(executions).toBe(1);
    expect(await db.select().from(settings)).toHaveLength(1);
  });

  it("claves distintas ejecutan cada una", async () => {
    await pay({ amount: "10.00" }, { idempotencyKey: "clave-a" });
    await pay({ amount: "10.00" }, { idempotencyKey: "clave-b" });
    expect(executions).toBe(2);
  });

  it("sin clave falla con un mensaje claro y no ejecuta", async () => {
    expect(await pay({ amount: "10.00" })).toMatchObject({
      ok: false,
      code: "idempotency_key_missing",
    });
    expect(executions).toBe(0);
  });

  it("una clave no vale para otra persona", async () => {
    await pay({ amount: "10.00" }, { idempotencyKey: "clave-3" });
    staffSession = staff({ staffMemberId: newId() });
    expect(await pay({ amount: "10.00" }, { idempotencyKey: "clave-3" })).toMatchObject({
      ok: false,
      code: "idempotency_conflict",
    });
    expect(executions).toBe(1);
  });

  it("si la acción falla, la clave no queda usada y se puede reintentar", async () => {
    let calls = 0;
    const flaky = defineAction({
      name: "test.flaky",
      access: { kind: "staff", permission: "settings.manage" },
      input: z.object({}),
      transactional: true,
      idempotent: true,
      handler: async () => {
        calls += 1;
        if (calls === 1) throw new ActionError("temporal", "Probá de nuevo.");
        return "ok";
      },
    });
    expect(await flaky({}, { idempotencyKey: "clave-4" })).toMatchObject({ ok: false });
    expect(await db.select().from(idempotencyKeys)).toHaveLength(0);
    expect(await flaky({}, { idempotencyKey: "clave-4" })).toEqual({ ok: true, data: "ok" });
  });
});

describe("límite de pedidos", () => {
  const rule = { limit: 3, windowSeconds: 60 };
  const T0 = new Date("2026-03-16T12:00:10.000Z");

  it("cuenta dentro de la ventana y rechaza al superar el límite, con el tiempo de espera", async () => {
    const results = [];
    for (let n = 0; n < 5; n++) results.push(await rateLimit(db, "k:a", rule, T0));
    expect(results.map((r) => r.allowed)).toEqual([true, true, true, false, false]);
    expect(results.map((r) => r.count)).toEqual([1, 2, 3, 4, 5]);
    expect(results[3].retryAfterSeconds).toBe(50);
  });

  it("en la ventana siguiente vuelve a contar desde cero", async () => {
    for (let n = 0; n < 4; n++) await rateLimit(db, "k:b", rule, T0);
    const next = await rateLimit(db, "k:b", rule, new Date("2026-03-16T12:01:05.000Z"));
    expect(next).toMatchObject({ allowed: true, count: 1 });
  });

  it("cada clave cuenta por separado", async () => {
    for (let n = 0; n < 4; n++) await rateLimit(db, "k:c1", rule, T0);
    expect((await rateLimit(db, "k:c2", rule, T0)).allowed).toBe(true);
  });

  it("pedidos simultáneos cuentan todos (sin perder ninguno)", async () => {
    await Promise.all(
      Array.from({ length: 10 }, () =>
        rateLimit(db, "k:par", { limit: 100, windowSeconds: 60 }, T0),
      ),
    );
    const [row] = await db
      .select()
      .from(rateLimitCounters)
      .where(eq(rateLimitCounters.key, "k:par"));
    expect(row.count).toBe(10);
  });

  it("una acción con límite devuelve un error claro al superarlo, por IP", async () => {
    const limited = defineAction({
      name: "test.limited",
      access: { kind: "public" },
      input: z.object({}),
      rateLimit: { limit: 2, windowSeconds: 3600 },
      handler: async () => "ok",
    });
    expect(await limited({})).toEqual({ ok: true, data: "ok" });
    expect(await limited({})).toEqual({ ok: true, data: "ok" });
    const blocked = await limited({});
    expect(blocked).toMatchObject({ ok: false, code: "rate_limited" });
    expect((blocked as { message: string }).message).toContain("demasiados intentos");
    clientIp = "198.51.100.9";
    expect(await limited({})).toEqual({ ok: true, data: "ok" });
  });

  it("los límites iniciales son los del plan", () => {
    expect(RATE_LIMITS.login).toEqual({ limit: 10, windowSeconds: 900 });
    expect(RATE_LIMITS.signUp).toEqual({ limit: 5, windowSeconds: 3600 });
    expect(RATE_LIMITS.recovery).toEqual({ limit: 3, windowSeconds: 3600 });
    expect(rateLimitKey("login", "ip", " 1.2.3.4 ")).toBe("login:ip:1.2.3.4");
  });
});
