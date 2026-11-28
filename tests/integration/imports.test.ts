import ExcelJS from "exceljs";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { AuthContext, StaffSession } from "../../src/core/auth/authorize";
import { importJobs, jobs, settings } from "../../src/core/db/schema";
import { newId } from "../../src/core/ids";
import {
  ImportError,
  cancelImport,
  clearImporters,
  confirmImport,
  createImportJob,
  defineImporter,
  getImportJob,
  registerImportJobHandlers,
} from "../../src/core/imports";
import { clearJobHandlers } from "../../src/core/jobs/registry";
import { claimNextJob, runJob } from "../../src/core/jobs/worker";
import { FakeStorageProvider } from "../../src/core/providers/storage";
import { setStorage } from "../../src/core/storage";
import {
  cancelImportAction,
  confirmImportAction,
  getImportStatusAction,
  uploadImportAction,
} from "../../src/modules/imports/actions/import-actions";
import { setActionRuntime } from "../../src/modules/_shared/runtime";
import { createTestDb, truncateAll } from "../helpers/db";

const testDb = createTestDb();
const { db } = testDb;
const ACTOR = newId();
const FUTURE = new Date(Date.now() + 10 * 365 * 24 * 3_600_000);

let storage = new FakeStorageProvider();
let saved: { key: string; value: string }[] = [];
let batches: number[] = [];
let failOnBatch: number | null = null;

function setupImporter(batchSize = 100) {
  clearImporters();
  defineImporter<{ key: string; value: string }>({
    type: "test_rows",
    label: "Filas de prueba",
    permission: "settings.manage",
    columns: [
      { key: "key", label: "Clave", required: true, aliases: ["codigo"] },
      { key: "value", label: "Valor", required: true },
    ],
    batchSize,
    validateRow: (row) => {
      const errors: { column: string; message: string }[] = [];
      if (!row.key) errors.push({ column: "Clave", message: "Falta la clave." });
      if (row.value.length > 20) errors.push({ column: "Valor", message: "Es demasiado largo." });
      return errors.length
        ? { ok: false, errors }
        : { ok: true, value: { key: row.key, value: row.value } };
    },
    save: async (tx, rows) => {
      batches.push(rows.length);
      if (failOnBatch !== null && batches.length === failOnBatch) throw new Error("falló la tanda");
      for (const row of rows) {
        await tx
          .insert(settings)
          .values({ id: newId(), scope: "business", key: row.key, value: row.value });
        saved.push(row);
      }
    },
  });
}

/** Corre todas las tareas listas, en orden. */
async function runAllJobs() {
  for (let guard = 0; guard < 20; guard++) {
    const job = await claimNextJob(db, "w", FUTURE);
    if (!job) return;
    await runJob(db, job, () => FUTURE);
  }
}

const csv = (text: string) => Buffer.from(text, "utf8");
const upload = (buffer: Buffer, filename = "datos.csv") =>
  createImportJob({ db, storage, type: "test_rows", filename, buffer, actorId: ACTOR });

beforeEach(async () => {
  await truncateAll(testDb);
  storage = new FakeStorageProvider();
  saved = [];
  batches = [];
  failOnBatch = null;
  clearJobHandlers();
  setupImporter();
  registerImportJobHandlers({ storage: () => storage });
});
afterAll(async () => {
  setActionRuntime();
  setStorage();
  await testDb.pool.end();
});

describe("motor de importación", () => {
  it("archivo correcto: sube, valida, confirma, importa por tandas y el archivo ya no existe", async () => {
    const { id } = await upload(csv("clave,valor\na,1\nb,2\nc,3\n"));
    expect(storage.privateObjects.size).toBe(1); // el archivo está en el espacio privado

    await runAllJobs();
    let job = await getImportJob(db, id);
    expect(job).toMatchObject({ status: "ready", totalRows: 3, validRows: 3, errorRows: 0 });
    expect(saved).toHaveLength(0); // todavía no se importó nada

    await confirmImport(db, id, ACTOR);
    await runAllJobs();
    job = await getImportJob(db, id);
    expect(job).toMatchObject({ status: "done", validRows: 3, fileKey: null });
    expect(job?.finishedAt).toBeInstanceOf(Date);
    expect(saved.map((r) => r.key)).toEqual(["a", "b", "c"]);
    expect(storage.privateObjects.size).toBe(0); // al terminar, el archivo ya no existe
    // Lo que se guardó queda a nombre de quien subió el archivo.
    const rows = await db.select().from(settings);
    expect(rows.every((r) => r.createdBy === ACTOR)).toBe(true);
    expect(job?.createdBy).toBe(ACTOR);
  });

  it("archivo con errores: muestra fila, columna y motivo (sin la fila completa) e importa solo las válidas", async () => {
    const { id } = await upload(
      csv("clave,valor\na,1\n,2\nc,este valor es demasiado largo para entrar\nd,4\n"),
    );
    await runAllJobs();
    const job = await getImportJob(db, id);
    expect(job).toMatchObject({ status: "ready", totalRows: 4, validRows: 2, errorRows: 2 });
    expect(job?.errorReport).toEqual([
      { row: 3, column: "Clave", message: "Falta la clave." },
      { row: 4, column: "Valor", message: "Es demasiado largo." },
    ]);
    expect(JSON.stringify(job?.errorReport)).not.toContain("este valor es demasiado largo");

    await confirmImport(db, id, ACTOR);
    await runAllJobs();
    expect(saved.map((r) => r.key)).toEqual(["a", "d"]);
    expect((await getImportJob(db, id))?.status).toBe("done");
  });

  it("cancelada: el archivo se borra y ya no se puede confirmar", async () => {
    const { id } = await upload(csv("clave,valor\na,1\n"));
    await runAllJobs();
    await cancelImport(db, storage, id, ACTOR);
    expect(await getImportJob(db, id)).toMatchObject({ status: "cancelled", fileKey: null });
    expect(storage.privateObjects.size).toBe(0);
    await expect(confirmImport(db, id, ACTOR)).rejects.toMatchObject({ code: "bad_status" });
    await runAllJobs();
    expect(saved).toHaveLength(0);
  });

  it("se puede cancelar mientras espera la validación", async () => {
    const { id } = await upload(csv("clave,valor\na,1\n"));
    await cancelImport(db, storage, id, ACTOR);
    await runAllJobs(); // la validación encontrará la importación cancelada y no hará nada
    expect((await getImportJob(db, id))?.status).toBe("cancelled");
  });

  it("falta una columna obligatoria: falla con un mensaje claro y borra el archivo", async () => {
    const { id } = await upload(csv("clave,otra\na,1\n"));
    await runAllJobs();
    const job = await getImportJob(db, id);
    expect(job?.status).toBe("failed");
    expect(job?.errorReport).toEqual([
      { row: 1, column: "Valor", message: 'Falta la columna "Valor".' },
    ]);
    expect(storage.privateObjects.size).toBe(0);
  });

  it("un archivo que no es un CSV ni una planilla, o vacío, falla y se borra", async () => {
    const binary = await upload(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01, 0x02]));
    const header = await upload(csv("clave,valor\n"));
    await runAllJobs();
    expect((await getImportJob(db, binary.id))?.status).toBe("failed");
    expect(await getImportJob(db, header.id)).toMatchObject({
      status: "failed",
      note: "El archivo no tiene filas para importar.",
    });
    expect(storage.privateObjects.size).toBe(0);
  });

  it("acepta planillas de Excel", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Hoja1");
    sheet.addRow(["Clave", "Valor"]);
    sheet.addRow(["x1", 10]);
    sheet.addRow(["x2", "dos"]);
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    const { id } = await upload(buffer, "planilla.xlsx");
    await runAllJobs();
    expect(await getImportJob(db, id)).toMatchObject({ status: "ready", validRows: 2 });
    await confirmImport(db, id, ACTOR);
    await runAllJobs();
    expect(saved).toEqual([
      { key: "x1", value: "10" },
      { key: "x2", value: "dos" },
    ]);
  });

  it("encabezados sin importar mayúsculas ni acentos, alias, separador punto y coma y BOM", async () => {
    const { id } = await upload(csv("﻿ CÓDIGO ;valor\na;1\nb;2\n"));
    await runAllJobs();
    expect(await getImportJob(db, id)).toMatchObject({ status: "ready", validRows: 2 });
  });

  it("importa por tandas: si una tanda falla, las anteriores se conservan y queda como fallida", async () => {
    clearImporters();
    clearJobHandlers();
    setupImporter(2);
    registerImportJobHandlers({ storage: () => storage });
    failOnBatch = 2;
    const { id } = await upload(csv("clave,valor\na,1\nb,2\nc,3\nd,4\ne,5\n"));
    await runAllJobs();
    await confirmImport(db, id, ACTOR);
    await runAllJobs();
    expect(batches).toEqual([2, 2]); // la segunda tanda falló y no siguió
    const job = await getImportJob(db, id);
    expect(job?.status).toBe("failed");
    expect(job?.note).toContain("Lo que ya se guardó se conserva");
    expect(saved.map((r) => r.key)).toEqual(["a", "b"]);
    expect(await db.select().from(settings)).toHaveLength(2);
    expect(storage.privateObjects.size).toBe(0);
  });

  it("confirmar dos veces importa una sola vez", async () => {
    const { id } = await upload(csv("clave,valor\na,1\nb,2\n"));
    await runAllJobs();
    const results = await Promise.allSettled([
      confirmImport(db, id, ACTOR),
      confirmImport(db, id, ACTOR),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    await runAllJobs();
    expect(saved).toHaveLength(2);
    expect(await db.select().from(jobs).where(eq(jobs.type, "imports.run"))).toHaveLength(1);
  });

  it("no se confirma una importación sin filas válidas ni una que no está lista", async () => {
    const { id } = await upload(csv("clave,valor\n,1\n"));
    await expect(confirmImport(db, id, ACTOR)).rejects.toMatchObject({ code: "bad_status" }); // todavía sin revisar
    await runAllJobs();
    await expect(confirmImport(db, id, ACTOR)).rejects.toMatchObject({ code: "nothing_to_import" });
    await expect(confirmImport(db, newId(), ACTOR)).rejects.toBeInstanceOf(ImportError);
  });

  it("rechaza un tipo desconocido y un archivo de más de 10 MB sin guardar nada", async () => {
    await expect(
      createImportJob({
        db,
        storage,
        type: "inventado",
        filename: "a.csv",
        buffer: csv("a"),
        actorId: ACTOR,
      }),
    ).rejects.toMatchObject({ code: "unknown_type" });
    await expect(upload(Buffer.alloc(10 * 1024 * 1024 + 1, 97))).rejects.toMatchObject({
      code: "too_large",
    });
    expect(storage.privateObjects.size).toBe(0);
    expect(await db.select().from(importJobs)).toHaveLength(0);
  });

  it("si falla el alta del trabajo, no queda el archivo huérfano", async () => {
    await expect(
      createImportJob({
        db,
        storage,
        type: "test_rows",
        filename: "a".repeat(300) + ".csv",
        buffer: csv("clave,valor\na,1\n"),
        actorId: "x".repeat(40),
      }),
    ).rejects.toBeDefined();
    expect(storage.privateObjects.size).toBe(0);
  });
});

describe("acciones de importación (permiso por importador)", () => {
  let session: StaffSession | null = null;
  let permissions = new Map<string, number | null>();

  beforeEach(() => {
    session = {
      staffMemberId: ACTOR,
      userId: newId(),
      isSuperadmin: false,
      method: "password",
      locationIds: [],
    };
    permissions = new Map([["settings.manage", null]]);
    setStorage(storage);
    setActionRuntime({
      getDb: () => db,
      getStaffSession: async () => session,
      getCustomerSession: async () => null,
      getAuthContext: (s): AuthContext => ({
        session: s,
        getPermissions: async () => permissions,
        isModuleEnabled: async () => true,
      }),
      getClientIp: async () => "127.0.0.1",
    });
  });

  const file = (text: string) => new File([text], "datos.csv", { type: "text/csv" });

  it("con el permiso del importador, sube, consulta el estado, confirma y cancela", async () => {
    const uploaded = await uploadImportAction({
      type: "test_rows",
      file: file("clave,valor\na,1\n"),
    });
    expect(uploaded.ok).toBe(true);
    const id = (uploaded as { data: { id: string } }).data.id;
    await runAllJobs();

    const status = await getImportStatusAction({ id });
    expect(status).toMatchObject({
      ok: true,
      data: { status: "ready", validRows: 1, totalRows: 1 },
    });

    expect(await confirmImportAction({ id })).toMatchObject({ ok: true });
    await runAllJobs();
    expect((await getImportJob(db, id))?.status).toBe("done");
    expect(await cancelImportAction({ id })).toMatchObject({ ok: false, code: "bad_status" });
  });

  it("sin el permiso del importador no sube, no confirma, no cancela ni ve el estado", async () => {
    const uploaded = await uploadImportAction({
      type: "test_rows",
      file: file("clave,valor\na,1\n"),
    });
    const id = (uploaded as { data: { id: string } }).data.id;
    permissions = new Map();
    expect(
      await uploadImportAction({ type: "test_rows", file: file("clave,valor\nb,2\n") }),
    ).toMatchObject({ ok: false, code: "unauthorized" });
    for (const action of [confirmImportAction, cancelImportAction, getImportStatusAction]) {
      expect(await action({ id })).toMatchObject({ ok: false, code: "unauthorized" });
    }
    expect(storage.privateObjects.size).toBe(1); // solo el del primer archivo
    session = null;
    expect(await getImportStatusAction({ id })).toMatchObject({ ok: false, code: "unauthorized" });
  });

  it("un tipo desconocido o un identificador que no existe dan un mensaje claro", async () => {
    expect(await uploadImportAction({ type: "inventado", file: file("a") })).toMatchObject({
      ok: false,
      code: "unknown_type",
    });
    expect(await getImportStatusAction({ id: newId() })).toMatchObject({
      ok: false,
      code: "not_found",
    });
    expect(z.string().safeParse("x").success).toBe(true);
  });
});
