import { eq } from "drizzle-orm";
import { z } from "zod";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { jobs } from "../../src/core/db/schema";
import { enqueue, findJob, JobPayloadError, registerCoreJobHandlers } from "../../src/core/jobs";
import { clearJobHandlers, registerJobHandler } from "../../src/core/jobs/registry";
import {
  claimNextJob,
  enqueueScheduledTasks,
  recoverStuckJobs,
  retryDelayMs,
  runJob,
  runWorker,
} from "../../src/core/jobs/worker";
import { createDb } from "../../src/core/db/client";
import { newId } from "../../src/core/ids";
import { createTestDb, truncateAll } from "../helpers/db";

const testDb = createTestDb();
const { db } = testDb;
const T0 = new Date("2026-03-16T12:00:00.000Z");
const minutes = (n: number) => n * 60_000;

beforeEach(async () => {
  clearJobHandlers();
  await truncateAll(testDb);
});
afterAll(async () => {
  await testDb.pool.end();
});

describe("cola de tareas", () => {
  it("una tarea encolada se ejecuta y queda hecha", async () => {
    const seen: unknown[] = [];
    registerJobHandler("demo.run", z.object({ n: z.number() }), async (payload) => {
      seen.push(payload);
    });
    const { id } = await enqueue(db, "demo.run", { n: 7 });
    const job = await claimNextJob(db, "worker-a", new Date(Date.now() + 1000));
    expect(job?.id).toBe(id);
    expect(job?.attempts).toBe(1);
    await runJob(db, job!);

    expect(seen).toEqual([{ n: 7 }]);
    const saved = await findJob(db, id!);
    expect(saved).toMatchObject({ status: "done", attempts: 1, lockedBy: null, lastError: null });
  });

  it("no toma tareas que todavía no les toca", async () => {
    registerJobHandler("demo.later", z.object({}), async () => {});
    await enqueue(db, "demo.later", {}, { runAt: new Date(T0.getTime() + minutes(10)) });
    expect(await claimNextJob(db, "w", T0)).toBeNull();
    expect(await claimNextJob(db, "w", new Date(T0.getTime() + minutes(11)))).not.toBeNull();
  });

  it("si falla, reintenta con espera creciente y termina dead con el error registrado", async () => {
    let calls = 0;
    registerJobHandler("demo.fail", z.object({}), async () => {
      calls += 1;
      throw new Error("se rompió");
    });
    const { id } = await enqueue(db, "demo.fail", {}, { runAt: T0, maxAttempts: 3 });

    let now = T0;
    for (let attempt = 1; attempt <= 3; attempt++) {
      const job = await claimNextJob(db, "w", now);
      expect(job, `intento ${attempt}`).not.toBeNull();
      await runJob(db, job!, () => now);
      const saved = await findJob(db, id!);
      if (attempt < 3) {
        expect(saved?.status).toBe("failed");
        const expectedNext = new Date(now.getTime() + retryDelayMs(attempt));
        expect(saved?.runAt.toISOString()).toBe(expectedNext.toISOString());
        // Antes de la espera no se vuelve a tomar.
        expect(await claimNextJob(db, "w", new Date(expectedNext.getTime() - 1))).toBeNull();
        now = expectedNext;
      } else {
        expect(saved?.status).toBe("dead");
        expect(saved?.lastError).toBe("se rompió");
      }
    }
    expect(calls).toBe(3);
    expect(await claimNextJob(db, "w", new Date(T0.getTime() + 24 * 3_600_000))).toBeNull();
  });

  it("una tarea sin manejador falla con un mensaje claro", async () => {
    const { id } = await enqueue(db, "demo.unknown", {}, { runAt: T0 });
    const job = await claimNextJob(db, "w", T0);
    await runJob(db, job!, () => T0);
    expect((await findJob(db, id!))?.lastError).toContain("No hay manejador");
  });

  it("rechaza un payload que no cumple el esquema", async () => {
    registerJobHandler("demo.strict", z.object({ email: z.string().email() }), async () => {});
    await expect(enqueue(db, "demo.strict", { email: "no" })).rejects.toThrow(JobPayloadError);
  });

  it("una tarea con la misma dedupe_key no se encola dos veces", async () => {
    const first = await enqueue(db, "demo.once", {}, { dedupeKey: "clave-1" });
    const second = await enqueue(db, "demo.once", {}, { dedupeKey: "clave-1" });
    const other = await enqueue(db, "demo.once", {}, { dedupeKey: "clave-2" });
    expect(first.enqueued).toBe(true);
    expect(second).toEqual({ enqueued: false, id: null });
    expect(other.enqueued).toBe(true);
    expect(await db.select().from(jobs)).toHaveLength(2);
  });

  it("encolar adentro de una transacción que se deshace no deja la tarea", async () => {
    await expect(
      db.transaction(async (tx) => {
        await enqueue(tx, "demo.tx", {});
        throw new Error("deshacer");
      }),
    ).rejects.toThrow("deshacer");
    expect(await db.select().from(jobs)).toHaveLength(0);

    await db.transaction(async (tx) => {
      await enqueue(tx, "demo.tx", {});
    });
    expect(await db.select().from(jobs)).toHaveLength(1);
  });

  it("una tarea running hace más de 10 minutos vuelve a pending", async () => {
    registerJobHandler("demo.stuck", z.object({}), async () => {});
    const { id } = await enqueue(db, "demo.stuck", {}, { runAt: T0 });
    await claimNextJob(db, "worker-caido", T0);

    expect(await recoverStuckJobs(db, new Date(T0.getTime() + minutes(9)))).toBe(0);
    expect((await findJob(db, id!))?.status).toBe("running");

    expect(await recoverStuckJobs(db, new Date(T0.getTime() + minutes(11)))).toBe(1);
    expect(await findJob(db, id!)).toMatchObject({ status: "pending", lockedBy: null });
  });

  it("dos workers a la vez no ejecutan la misma tarea", async () => {
    const executions = new Map<string, number>();
    registerJobHandler(
      "demo.parallel",
      z.object({ n: z.number() }),
      async (_payload, { jobId }) => {
        executions.set(jobId, (executions.get(jobId) ?? 0) + 1);
        await new Promise((resolve) => setTimeout(resolve, 5));
      },
    );
    for (let n = 0; n < 30; n++) await enqueue(db, "demo.parallel", { n }, { runAt: T0 });

    const second = createDb(process.env.TEST_DATABASE_URL!);
    const claimedBy: Record<string, number> = { a: 0, b: 0 };
    async function drain(name: "a" | "b", executor: typeof db) {
      for (;;) {
        const job = await claimNextJob(executor, `worker-${name}`, new Date(T0.getTime() + 1000));
        if (!job) return;
        claimedBy[name] += 1;
        await runJob(executor, job);
      }
    }
    await Promise.all([drain("a", db), drain("b", second.db)]);
    await second.pool.end();

    expect(executions.size).toBe(30);
    expect([...executions.values()].every((count) => count === 1)).toBe(true);
    expect(claimedBy.a + claimedBy.b).toBe(30);
    expect(await db.select().from(jobs).where(eq(jobs.status, "done"))).toHaveLength(30);
  });

  it("las tareas programadas no se duplican dentro del mismo horario", async () => {
    const tasks = [{ type: "demo.cron", everyMs: minutes(60) }];
    await enqueueScheduledTasks(db, new Date("2026-03-16T12:05:00Z"), tasks);
    await enqueueScheduledTasks(db, new Date("2026-03-16T12:50:00Z"), tasks);
    expect(await db.select().from(jobs)).toHaveLength(1);
    await enqueueScheduledTasks(db, new Date("2026-03-16T13:01:00Z"), tasks);
    expect(await db.select().from(jobs)).toHaveLength(2);
  });

  it("jobs.cleanup borra las hechas de más de 14 días y deja el resto", async () => {
    registerCoreJobHandlers();
    const now = new Date("2026-03-30T12:00:00Z");
    const old = new Date("2026-03-10T12:00:00Z");
    const recent = new Date("2026-03-25T12:00:00Z");
    const ids = { oldDone: newId(), recentDone: newId(), oldPending: newId(), oldDead: newId() };
    const make = (status: string, updatedAt: Date, id: string) =>
      db.insert(jobs).values({
        id,
        type: "x",
        payload: {},
        status,
        // La pendiente vieja corre en el futuro: el worker toma primero la tarea de limpieza.
        runAt: status === "pending" ? new Date("2027-01-01T00:00:00Z") : updatedAt,
        createdAt: updatedAt,
        updatedAt,
      });
    await make("done", old, ids.oldDone);
    await make("done", recent, ids.recentDone);
    await make("pending", old, ids.oldPending);
    await make("dead", old, ids.oldDead);

    await enqueue(db, "jobs.cleanup", {}, { runAt: now });
    const job = await claimNextJob(db, "w", now);
    await runJob(db, job!, () => now);

    const left = (await db.select().from(jobs)).map((row) => row.id).sort();
    expect(left).toEqual([job!.id, ids.recentDone, ids.oldPending, ids.oldDead].sort());
  });

  it("al recibir la señal de apagado termina la tarea en curso y sale", async () => {
    let started!: () => void;
    const hasStarted = new Promise<void>((resolve) => (started = resolve));
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    registerJobHandler("demo.slow", z.object({}), async () => {
      started();
      await gate;
    });
    const { id } = await enqueue(db, "demo.slow", {});

    const controller = new AbortController();
    const finished = runWorker(db, {
      workerId: "w",
      signal: controller.signal,
      pollIntervalMs: 20,
      log: () => {},
    });
    await hasStarted;
    controller.abort();
    release();
    await finished;

    expect((await findJob(db, id!))?.status).toBe("done");
  });
});

describe("limpiezas programadas de seguridad (P10)", () => {
  it("las tareas de limpieza borran lo viejo y dejan lo reciente", async () => {
    const { registerCoreJobHandlers } = await import("../../src/core/jobs");
    const { idempotencyKeys, rateLimitCounters } = await import("../../src/core/db/schema");
    clearJobHandlers();
    registerCoreJobHandlers();
    const now = new Date("2026-03-30T12:00:00Z");
    const oldDate = new Date("2026-03-01T12:00:00Z");
    const recent = new Date("2026-03-29T12:00:00Z");

    await db.insert(idempotencyKeys).values([
      { key: "vieja", action: "a", actor: null, result: null, createdAt: oldDate },
      { key: "reciente", action: "a", actor: null, result: null, createdAt: recent },
    ]);
    await db.insert(rateLimitCounters).values([
      { key: "vieja", windowStart: oldDate, count: 3 },
      { key: "reciente", windowStart: new Date("2026-03-30T11:00:00Z"), count: 3 },
    ]);

    for (const type of ["idempotency_keys.cleanup", "rate_limits.cleanup"]) {
      await enqueue(db, type, {}, { runAt: now });
      const job = await claimNextJob(db, "w", now);
      await runJob(db, job!, () => now);
    }
    expect((await db.select().from(idempotencyKeys)).map((r) => r.key)).toEqual(["reciente"]);
    expect((await db.select().from(rateLimitCounters)).map((r) => r.key)).toEqual(["reciente"]);
  });
});
