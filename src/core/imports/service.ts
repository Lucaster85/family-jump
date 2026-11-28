import { and, desc, eq, inArray } from "drizzle-orm";
import { runAs } from "../db/actor";
import type { Database } from "../db/client";
import { importJobs } from "../db/schema";
import { withTransaction } from "../db/transaction";
import { nowUtc } from "../dates";
import { newId } from "../ids";
import { enqueue } from "../jobs/enqueue";
import { registerJobHandler } from "../jobs/registry";
import type { StorageProvider } from "../providers/storage";
import { privateFileKey } from "../storage/images";
import { z } from "zod";
import { getImporter } from "./importers";
import { validateTable } from "./importers";
import { ImportFileError, MAX_IMPORT_BYTES, detectFormat, parseTable } from "./table";

export class ImportError extends Error {
  constructor(
    readonly code: "unknown_type" | "too_large" | "not_found" | "bad_status" | "nothing_to_import",
    message: string,
  ) {
    super(message);
    this.name = "ImportError";
  }
}

type ImportJobRow = typeof importJobs.$inferSelect;

/**
 * Sube un archivo: lo guarda en el almacenamiento PRIVADO, crea el trabajo y encola la validación en
 * segundo plano. El archivo se guarda antes de abrir la transacción (nada externo adentro de una transacción).
 */
export async function createImportJob(params: {
  db: Database;
  storage: StorageProvider;
  type: string;
  filename: string;
  buffer: Buffer;
  actorId: string | null;
  locationId?: string | null;
  related?: { type: string; id: string };
}): Promise<{ id: string }> {
  if (!getImporter(params.type))
    throw new ImportError("unknown_type", "Ese tipo de importación no existe.");
  if (params.buffer.length > MAX_IMPORT_BYTES)
    throw new ImportError("too_large", "El archivo pesa más de 10 MB.");

  const format = detectFormat(params.buffer);
  const fileKey = privateFileKey("imports", format);
  await params.storage.putPrivate(fileKey, params.buffer, {
    contentType:
      format === "xlsx"
        ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        : "text/csv",
  });

  const id = newId();
  const now = nowUtc();
  try {
    await runAs(params.actorId, () =>
      withTransaction(
        async (tx) => {
          await tx.insert(importJobs).values({
            id,
            type: params.type,
            status: "uploaded",
            fileKey,
            originalFilename: params.filename.slice(0, 255),
            relatedType: params.related?.type ?? null,
            relatedId: params.related?.id ?? null,
            locationId: params.locationId ?? null,
            createdAt: now,
            updatedAt: now,
          });
          await enqueue(tx, "imports.validate", { importJobId: id });
        },
        { db: params.db },
      ),
    );
  } catch (error) {
    await params.storage.delete("private", fileKey).catch(() => {});
    throw error;
  }
  return { id };
}

/** Confirma una importación lista: pasa a `importing` y encola la importación por tandas. Una sola vez. */
export async function confirmImport(
  db: Database,
  id: string,
  actorId: string | null,
): Promise<void> {
  await runAs(actorId, () =>
    withTransaction(
      async (tx) => {
        const [job] = await tx.select().from(importJobs).where(eq(importJobs.id, id)).limit(1);
        if (!job) throw new ImportError("not_found", "No encontramos esa importación.");
        if (job.status !== "ready")
          throw new ImportError("bad_status", "Esta importación ya no se puede confirmar.");
        if (job.validRows === 0)
          throw new ImportError("nothing_to_import", "No hay filas válidas para importar.");
        const [update] = await tx
          .update(importJobs)
          .set({ status: "importing" })
          .where(and(eq(importJobs.id, id), eq(importJobs.status, "ready")));
        // Dos confirmaciones a la vez: solo una pasa.
        if ((update as unknown as { affectedRows: number }).affectedRows !== 1) {
          throw new ImportError("bad_status", "Esta importación ya se confirmó.");
        }
        await enqueue(tx, "imports.run", { importJobId: id });
      },
      { db },
    ),
  );
}

/** Cancela una importación que todavía no se importó y borra el archivo. */
export async function cancelImport(
  db: Database,
  storage: StorageProvider,
  id: string,
  actorId: string | null,
): Promise<void> {
  const fileKey = await runAs(actorId, () =>
    withTransaction(
      async (tx) => {
        const [job] = await tx.select().from(importJobs).where(eq(importJobs.id, id)).limit(1);
        if (!job) throw new ImportError("not_found", "No encontramos esa importación.");
        if (!["uploaded", "validating", "ready"].includes(job.status)) {
          throw new ImportError("bad_status", "Esta importación ya no se puede cancelar.");
        }
        await tx
          .update(importJobs)
          .set({ status: "cancelled", finishedAt: nowUtc(), fileKey: null })
          .where(eq(importJobs.id, id));
        return job.fileKey;
      },
      { db },
    ),
  );
  if (fileKey) await storage.delete("private", fileKey);
}

export async function getImportJob(db: Database, id: string): Promise<ImportJobRow | null> {
  const [job] = await db.select().from(importJobs).where(eq(importJobs.id, id)).limit(1);
  return job ?? null;
}

/** Historial de importaciones, la más reciente primero. */
export async function listImportJobs(
  db: Database,
  options: { types?: string[]; limit?: number } = {},
) {
  const query = db.select().from(importJobs);
  const filtered = options.types?.length
    ? query.where(inArray(importJobs.type, options.types))
    : query;
  return filtered
    .orderBy(desc(importJobs.createdAt), desc(importJobs.id))
    .limit(options.limit ?? 50);
}

const payloadSchema = z.object({ importJobId: z.string() });

async function finish(
  db: Database,
  storage: StorageProvider,
  job: ImportJobRow,
  values: Partial<typeof importJobs.$inferInsert>,
) {
  // El archivo se borra siempre al terminar, salga como salga.
  if (job.fileKey) await storage.delete("private", job.fileKey).catch(() => {});
  await db
    .update(importJobs)
    .set({ ...values, fileKey: null, finishedAt: nowUtc() })
    .where(eq(importJobs.id, job.id));
}

/**
 * Tareas del motor: `imports.validate` (revisa el archivo en segundo plano y deja el informe) e
 * `imports.run` (importa por tandas y borra el archivo). Se pueden correr dos veces sin daño.
 */
export function registerImportJobHandlers(deps: { storage: () => StorageProvider }): void {
  registerJobHandler("imports.validate", payloadSchema, async ({ importJobId }, { db }) => {
    const database = db as Database;
    const storage = deps.storage();
    const job = await getImportJob(database, importJobId);
    if (!job || job.status !== "uploaded" || !job.fileKey) return;
    await database
      .update(importJobs)
      .set({ status: "validating" })
      .where(eq(importJobs.id, job.id));

    const importer = getImporter(job.type);
    try {
      if (!importer) throw new ImportFileError("Ese tipo de importación ya no existe.");
      const table = await parseTable(await storage.getPrivate(job.fileKey));
      const report = validateTable(importer, table);
      if (report.missingColumns.length > 0) {
        await finish(database, storage, job, {
          status: "failed",
          totalRows: report.total,
          errorReport: report.missingColumns.map((label) => ({
            row: 1,
            column: label,
            message: `Falta la columna "${label}".`,
          })),
        });
        return;
      }
      if (report.total === 0) {
        await finish(database, storage, job, {
          status: "failed",
          note: "El archivo no tiene filas para importar.",
        });
        return;
      }
      await database
        .update(importJobs)
        .set({
          status: "ready",
          totalRows: report.total,
          validRows: report.valid.length,
          errorRows: report.errorRows,
          errorReport: report.errors,
        })
        .where(eq(importJobs.id, job.id));
    } catch (error) {
      const message =
        error instanceof ImportFileError ? error.message : "No pudimos leer el archivo.";
      await finish(database, storage, job, { status: "failed", note: message });
    }
  });

  registerJobHandler("imports.run", payloadSchema, async ({ importJobId }, { db }) => {
    const database = db as Database;
    const storage = deps.storage();
    const job = await getImportJob(database, importJobId);
    if (!job || job.status !== "importing") return;

    try {
      const importer = getImporter(job.type);
      if (!job.fileKey || !importer) throw new Error("Falta el archivo o el importador.");
      const table = await parseTable(await storage.getPrivate(job.fileKey));
      const { valid } = validateTable(importer, table);
      const size = importer.batchSize ?? 100;
      // Lo que se guarde queda a nombre de quien subió el archivo.
      for (let start = 0; start < valid.length; start += size) {
        const batch = valid.slice(start, start + size);
        await runAs(job.createdBy, () =>
          withTransaction(
            (tx) =>
              importer.save(tx, batch, {
                actorId: job.createdBy,
                locationId: job.locationId,
                importJobId: job.id,
              }),
            {
              db: database,
            },
          ),
        );
      }
      await finish(database, storage, job, { status: "done", validRows: valid.length });
    } catch (error) {
      console.error(`La importación ${job.id} falló:`, error);
      await finish(database, storage, job, {
        status: "failed",
        note: "La importación se interrumpió. Lo que ya se guardó se conserva.",
      });
    }
  });
}
