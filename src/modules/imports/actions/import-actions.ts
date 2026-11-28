"use server";

import { z } from "zod";
import "@/modules/_shared/importers";
import { getImporter } from "@/core/imports/importers";
import {
  ImportError,
  cancelImport,
  confirmImport,
  createImportJob,
  getImportJob,
} from "@/core/imports/service";
import { getStorage } from "@/core/storage";
import { defineAction } from "@/modules/_shared/action";
import { ActionError } from "@/modules/_shared/errors";

/** El permiso de cada acción es el del importador del trabajo (cada tipo declara el suyo). */
const typePermission = async (type: string) => {
  const importer = getImporter(type);
  if (!importer) throw new ActionError("unknown_type", "Ese tipo de importación no existe.");
  return importer.permission;
};

const jobPermission = async (
  input: { id: string },
  { db }: { db: Parameters<typeof getImportJob>[0] },
) => {
  const job = await getImportJob(db, input.id);
  if (!job) throw new ActionError("not_found", "No encontramos esa importación.");
  return typePermission(job.type);
};

const mapImportError = (error: unknown): never => {
  if (error instanceof ImportError) throw new ActionError(error.code, error.message);
  throw error;
};

/** Sube un archivo (CSV o planilla) y empieza la validación en segundo plano. */
export const uploadImportAction = defineAction({
  name: "imports.upload",
  access: { kind: "staff", permission: (input: { type: string }) => typePermission(input.type) },
  input: z.object({ type: z.string().min(1).max(60), file: z.instanceof(File) }),
  handler: async ({ type, file }, { db, staff }) => {
    try {
      const { id } = await createImportJob({
        db: db as Parameters<typeof createImportJob>[0]["db"],
        storage: getStorage(),
        type,
        filename: file.name,
        buffer: Buffer.from(await file.arrayBuffer()),
        actorId: staff?.actorId ?? null,
      });
      return { id };
    } catch (error) {
      return mapImportError(error);
    }
  },
});

/** Confirma la importación: se importan las filas válidas, por tandas. */
export const confirmImportAction = defineAction({
  name: "imports.confirm",
  access: { kind: "staff", permission: jobPermission },
  input: z.object({ id: z.string().min(1).max(26) }),
  handler: async ({ id }, { db, staff }) => {
    try {
      await confirmImport(db as Parameters<typeof confirmImport>[0], id, staff?.actorId ?? null);
    } catch (error) {
      mapImportError(error);
    }
  },
});

/** Cancela la importación y borra el archivo. */
export const cancelImportAction = defineAction({
  name: "imports.cancel",
  access: { kind: "staff", permission: jobPermission },
  input: z.object({ id: z.string().min(1).max(26) }),
  handler: async ({ id }, { db, staff }) => {
    try {
      await cancelImport(
        db as Parameters<typeof cancelImport>[0],
        getStorage(),
        id,
        staff?.actorId ?? null,
      );
    } catch (error) {
      mapImportError(error);
    }
  },
});

/** Estado de una importación (la pantalla la consulta mientras se valida o se importa). */
export const getImportStatusAction = defineAction({
  name: "imports.status",
  access: { kind: "staff", permission: jobPermission },
  input: z.object({ id: z.string().min(1).max(26) }),
  handler: async ({ id }, { db }) => {
    const job = await getImportJob(db as Parameters<typeof getImportJob>[0], id);
    if (!job) throw new ActionError("not_found", "No encontramos esa importación.");
    return {
      id: job.id,
      type: job.type,
      status: job.status,
      filename: job.originalFilename,
      totalRows: job.totalRows,
      validRows: job.validRows,
      errorRows: job.errorRows,
      errors: job.errorReport ?? [],
      note: job.note,
    };
  },
});
