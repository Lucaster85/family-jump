import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { jobs, notificationsLog } from "../../src/core/db/schema";
import { sendEmail } from "../../src/core/email";
import { registerEmailJobHandler, type EmailRuntimeConfig } from "../../src/core/email/handler";
import { clearJobHandlers } from "../../src/core/jobs/registry";
import { claimNextJob, runJob } from "../../src/core/jobs/worker";
import { newId } from "../../src/core/ids";
import {
  FakeEmailProvider,
  NoopEmailProvider,
  type EmailProvider,
} from "../../src/core/providers/email";
import { createTestDb, truncateAll } from "../helpers/db";

const testDb = createTestDb();
const { db } = testDb;
const brand = async () => ({ name: "Salto Alto", logoUrl: null });

let provider: EmailProvider = new FakeEmailProvider();
let config: EmailRuntimeConfig = { appEnv: "local" };
const logs: string[] = [];

function useHandler() {
  clearJobHandlers();
  registerEmailJobHandler({
    provider: () => provider,
    config: () => config,
    brand,
    log: (m) => logs.push(m),
  });
}

/** Corre la próxima tarea lista (en el futuro lejano, para saltear las esperas de reintento). */
async function runNextJob(at = new Date(Date.now() + 365 * 24 * 3_600_000)) {
  const job = await claimNextJob(db, "test-worker", at);
  if (!job) return null;
  await runJob(db, job, () => at);
  return job.id;
}

const CODE = "482913";

beforeEach(async () => {
  await truncateAll(testDb);
  provider = new FakeEmailProvider();
  config = { appEnv: "local" };
  logs.length = 0;
  useHandler();
});
afterAll(async () => {
  await testDb.pool.end();
});

describe("email", () => {
  it("con el doble de prueba, el envío queda registrado como enviado", async () => {
    const related = { type: "user", id: newId() };
    const { notificationId } = await sendEmail(
      db,
      "verification-code",
      "ana@ejemplo.com",
      { code: CODE },
      related,
    );

    const [queued] = await db
      .select()
      .from(notificationsLog)
      .where(eq(notificationsLog.id, notificationId));
    expect(queued).toMatchObject({
      status: "queued",
      recipient: "ana@ejemplo.com",
      relatedType: "user",
      relatedId: related.id,
    });

    await runNextJob();
    const fake = provider as FakeEmailProvider;
    expect(fake.sent).toHaveLength(1);
    expect(fake.sent[0].to).toBe("ana@ejemplo.com");
    expect(fake.sent[0].text).toContain(CODE);

    const [row] = await db
      .select()
      .from(notificationsLog)
      .where(eq(notificationsLog.id, notificationId));
    expect(row).toMatchObject({
      status: "sent",
      template: "verification-code",
      providerMessageId: "fake-1",
      originalRecipient: null,
    });
    expect(row.sentAt).toBeInstanceOf(Date);
    expect(row.subject).toContain("Salto Alto");
  });

  it("el registro no guarda el contenido ni los códigos, y el trabajo los borra al terminar", async () => {
    const { notificationId } = await sendEmail(db, "verification-code", "ana@ejemplo.com", {
      code: CODE,
    });
    // Mientras espera, el dato necesario para armar el email está en el trabajo...
    const [pending] = await db.select().from(jobs);
    expect(JSON.stringify(pending.payload)).toContain(CODE);

    await runNextJob();
    // ...y al terminar ya no está en ningún lado.
    const [row] = await db
      .select()
      .from(notificationsLog)
      .where(eq(notificationsLog.id, notificationId));
    expect(JSON.stringify(row)).not.toContain(CODE);
    const [done] = await db.select().from(jobs);
    expect(done.status).toBe("done");
    expect(JSON.stringify(done.payload)).not.toContain(CODE);
  });

  it("sin proveedor, el envío queda skipped, nada falla y el contenido se ve en el registro del servidor", async () => {
    provider = new NoopEmailProvider();
    const { notificationId } = await sendEmail(db, "verification-code", "ana@ejemplo.com", {
      code: CODE,
    });
    await runNextJob();

    const [row] = await db
      .select()
      .from(notificationsLog)
      .where(eq(notificationsLog.id, notificationId));
    expect(row.status).toBe("skipped");
    expect(row.providerMessageId).toBeNull();
    expect((await db.select().from(jobs))[0].status).toBe("done");
    expect(logs.join("\n")).toContain(CODE); // fuera de producción se muestra, para probar los flujos
  });

  it("en producción sin proveedor el contenido NO se muestra en el registro del servidor", async () => {
    provider = new NoopEmailProvider();
    config = { appEnv: "production" };
    await sendEmail(db, "verification-code", "ana@ejemplo.com", { code: CODE });
    await runNextJob();
    expect(logs.join("\n")).not.toContain(CODE);
  });

  it("en el ambiente de test desvía el email y guarda el destinatario original", async () => {
    config = { appEnv: "test", testRedirect: "equipo@ejemplo.com" };
    const { notificationId } = await sendEmail(db, "test", "cliente-real@ejemplo.com", {});
    await runNextJob();

    const fake = provider as FakeEmailProvider;
    expect(fake.sent.map((e) => e.to)).toEqual(["equipo@ejemplo.com"]);
    const [row] = await db
      .select()
      .from(notificationsLog)
      .where(eq(notificationsLog.id, notificationId));
    expect(row).toMatchObject({
      status: "sent",
      recipient: "equipo@ejemplo.com",
      originalRecipient: "cliente-real@ejemplo.com",
    });
  });

  it("en el ambiente de test sin destinatario de desvío no sale ningún email", async () => {
    config = { appEnv: "test" };
    const { notificationId } = await sendEmail(db, "test", "cliente-real@ejemplo.com", {});
    await runNextJob();
    expect((provider as FakeEmailProvider).sent).toHaveLength(0);
    const [row] = await db
      .select()
      .from(notificationsLog)
      .where(eq(notificationsLog.id, notificationId));
    expect(row.status).toBe("skipped");
    expect(row.error).toContain("TEST_EMAIL_REDIRECT");
  });

  it("registra el fallo del proveedor y se reintenta hasta enviarse", async () => {
    const fake = provider as FakeEmailProvider;
    fake.failNext(new Error("Resend respondió 500"));
    const { notificationId } = await sendEmail(db, "test", "ana@ejemplo.com", {});

    await runNextJob();
    let [row] = await db
      .select()
      .from(notificationsLog)
      .where(eq(notificationsLog.id, notificationId));
    expect(row).toMatchObject({ status: "failed", error: "Resend respondió 500" });
    expect((await db.select().from(jobs))[0].status).toBe("failed"); // espera para reintentar

    await runNextJob(new Date(Date.now() + 2 * 365 * 24 * 3_600_000));
    [row] = await db.select().from(notificationsLog).where(eq(notificationsLog.id, notificationId));
    expect(row.status).toBe("sent");
    expect(row.error).toBeNull();
    expect(fake.sent).toHaveLength(1);
  });

  it("si la tarea corre dos veces, el email se envía una sola vez", async () => {
    const { notificationId } = await sendEmail(db, "test", "ana@ejemplo.com", {});
    const jobId = await runNextJob();
    // Simula una repetición de la misma tarea (por ejemplo, tras un corte).
    await db.update(jobs).set({ status: "pending" }).where(eq(jobs.id, jobId!));
    await runNextJob();
    expect((provider as FakeEmailProvider).sent).toHaveLength(1);
    const rows = await db
      .select()
      .from(notificationsLog)
      .where(eq(notificationsLog.id, notificationId));
    expect(rows[0].status).toBe("sent");
  });

  it("encolar adentro de una transacción que se deshace no deja ni fila ni tarea", async () => {
    await expect(
      db.transaction(async (tx) => {
        await sendEmail(tx, "test", "ana@ejemplo.com", {});
        throw new Error("deshacer");
      }),
    ).rejects.toThrow("deshacer");
    expect(await db.select().from(notificationsLog)).toHaveLength(0);
    expect(await db.select().from(jobs)).toHaveLength(0);
  });

  it("rechaza datos inválidos antes de encolar", async () => {
    await expect(
      sendEmail(db, "verification-code", "ana@ejemplo.com", { code: "12" }),
    ).rejects.toThrow();
    expect(await db.select().from(notificationsLog)).toHaveLength(0);
  });
});
