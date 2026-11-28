import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { GET } from "../../src/app/api/health/route";
import { getPool } from "../../src/core/db/client";
import { WORKER_MAX_SILENCE_MS, checkHealth, recordHeartbeat } from "../../src/core/health";
import {
  claimNextJob,
  enqueueScheduledTasks,
  runJob,
  SCHEDULED_TASKS,
} from "../../src/core/jobs/worker";
import { clearJobHandlers } from "../../src/core/jobs/registry";
import { registerCoreJobHandlers } from "../../src/core/jobs";
import { serviceHeartbeats } from "../../src/core/db/schema";
import { createTestDb, truncateAll } from "../helpers/db";

const testDb = createTestDb();
const { db } = testDb;
const NOW = new Date("2026-03-16T12:00:00.000Z");
const minutes = (n: number) => new Date(NOW.getTime() + n * 60_000);

beforeEach(async () => {
  await truncateAll(testDb);
});
afterAll(async () => {
  await testDb.pool.end();
  await getPool().end();
});

describe("/api/health", () => {
  it("responde bien con la base al día y el worker con señales (ambiente de prueba: se exige el worker)", async () => {
    await recordHeartbeat(db, "worker", new Date());
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  });

  it("responde mal sin señales del worker", async () => {
    const response = await GET();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: "error" });
  });
});

describe("salud: los tres casos", () => {
  const healthy = (overrides: Partial<Parameters<typeof checkHealth>[0]> = {}) =>
    checkHealth({ db, runner: testDb.pool, requireWorker: true, ...overrides }, NOW);

  it("todo bien: base que contesta, sin migraciones pendientes y worker con señales recientes", async () => {
    await recordHeartbeat(db, "worker", NOW);
    expect(await healthy()).toEqual({ ok: true, problems: [] });
  });

  it("caso 1: la base no contesta", async () => {
    const broken = {
      query: async () => {
        throw Object.assign(new Error("ECONNREFUSED"), { code: "ECONNREFUSED" });
      },
    };
    expect(await healthy({ runner: broken })).toEqual({ ok: false, problems: ["database"] });
  });

  it("caso 2: hay migraciones pendientes", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "fj-health-"));
    mkdirSync(path.join(dir, "meta"));
    writeFileSync(
      path.join(dir, "meta", "_journal.json"),
      JSON.stringify({ entries: [{ when: 9_999_999_999_999 }] }),
    );
    await recordHeartbeat(db, "worker", NOW);
    expect(await healthy({ migrationsDir: dir })).toEqual({ ok: false, problems: ["migrations"] });
  });

  it("caso 3: el worker no dio señales en 5 minutos", async () => {
    await recordHeartbeat(db, "worker", NOW);
    expect(WORKER_MAX_SILENCE_MS).toBe(300_000);
    expect(
      (await checkHealth({ db, runner: testDb.pool, requireWorker: true }, minutes(4))).ok,
    ).toBe(true);
    expect(await checkHealth({ db, runner: testDb.pool, requireWorker: true }, minutes(6))).toEqual(
      { ok: false, problems: ["worker"] },
    );
  });

  it("sin ningún registro del worker responde mal, salvo en local, donde no se lo exige", async () => {
    expect(await healthy()).toEqual({ ok: false, problems: ["worker"] });
    expect(await healthy({ requireWorker: false })).toEqual({ ok: true, problems: [] });
  });

  it("el trabajo system.heartbeat actualiza la señal cada minuto, sin duplicarse dentro del mismo minuto", async () => {
    clearJobHandlers();
    registerCoreJobHandlers();
    expect(SCHEDULED_TASKS.find((task) => task.type === "system.heartbeat")?.everyMs).toBe(60_000);
    const tasks = SCHEDULED_TASKS.filter((task) => task.type === "system.heartbeat");
    await enqueueScheduledTasks(db, new Date("2026-03-16T12:00:05Z"), tasks);
    await enqueueScheduledTasks(db, new Date("2026-03-16T12:00:40Z"), tasks);
    const job = await claimNextJob(db, "w", new Date(Date.now() + 1000));
    await runJob(db, job!, () => new Date("2026-03-16T12:00:41Z"));
    expect(await claimNextJob(db, "w", new Date(Date.now() + 1000))).toBeNull();
    const [beat] = await db.select().from(serviceHeartbeats);
    expect(beat).toMatchObject({ service: "worker" });
    expect(beat.lastSeenAt.toISOString()).toBe("2026-03-16T12:00:41.000Z");
  });
});
