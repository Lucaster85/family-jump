"use server";

import { z } from "zod";
import { auditActorOf } from "@/core/audit";
import {
  legalContentSchema,
  legalDocumentSettingsSchema,
  publishLegalVersion,
  requireLegalDocument,
  resetLegalDraft,
  saveLegalDraft,
  updateLegalDocumentSettings,
} from "@/core/consents";
import type { DbExecutor } from "@/core/db/client";
import { isEmailEnabled } from "@/core/email";
import { defineAction } from "@/modules/_shared/action";
import { ActionError, MESSAGES } from "@/modules/_shared/errors";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { asAction } from "../errors";

/**
 * Textos legales versionados (plan de la etapa 2, paso C3). Editar el borrador y la vigencia con
 * `legal.edit`; publicar con `legal.publish`. Los dos, solo con ingreso personal (sin PIN).
 */

const id = z.string().length(26);

/** El texto de grupos solo existe con el módulo "Grupos y contingentes" prendido. */
async function requireVisibleDocument(db: DbExecutor, documentId: string) {
  const document = await requireLegalDocument(db, documentId);
  if (
    document.kind === "group_waiver" &&
    !(await getActionRuntime().getAuthContext(null).isModuleEnabled("groups"))
  )
    throw new ActionError("unauthorized", MESSAGES.unauthorized);
  return document;
}

export const saveLegalDraftAction = defineAction({
  name: "legal.saveDraft",
  access: { kind: "staff", permission: "legal.edit" },
  transactional: true,
  input: z.object({ id, content: legalContentSchema }),
  handler: ({ id: documentId, content }, { db }) =>
    asAction(async () => {
      await requireVisibleDocument(db, documentId);
      return saveLegalDraft(db, documentId, content);
    }),
});

export const resetLegalDraftAction = defineAction({
  name: "legal.resetDraft",
  access: { kind: "staff", permission: "legal.edit" },
  transactional: true,
  input: z.object({ id }),
  handler: ({ id: documentId }, { db }) =>
    asAction(async () => {
      await requireVisibleDocument(db, documentId);
      return resetLegalDraft(db, documentId);
    }),
});

/** Publica el borrador: es la versión vigente desde ahora. La primera siempre exige firmar. */
export const publishLegalVersionAction = defineAction({
  name: "legal.publish",
  access: { kind: "staff", permission: "legal.publish" },
  transactional: true,
  idempotent: true,
  invalidatesWebContent: true,
  input: z.object({
    id,
    requiresResign: z.boolean(),
    changeNote: z.string().trim().max(300).default(""),
  }),
  handler: ({ id: documentId, requiresResign, changeNote }, { db, staff, actorId }) =>
    asAction(async () => {
      await requireVisibleDocument(db, documentId);
      return publishLegalVersion(db as Parameters<typeof publishLegalVersion>[0], {
        legalDocumentId: documentId,
        requiresResign,
        changeNote,
        actor: auditActorOf(staff!),
        actorId,
        notifySigners: isEmailEnabled(),
      });
    }),
});

export const updateLegalDocumentAction = defineAction({
  name: "legal.updateSettings",
  access: { kind: "staff", permission: "legal.edit" },
  transactional: true,
  input: z.object({ id, settings: legalDocumentSettingsSchema }),
  handler: ({ id: documentId, settings }, { db, staff }) =>
    asAction(async () => {
      await requireVisibleDocument(db, documentId);
      await updateLegalDocumentSettings(
        db as Parameters<typeof updateLegalDocumentSettings>[0],
        documentId,
        settings,
        auditActorOf(staff!),
      );
    }),
});
