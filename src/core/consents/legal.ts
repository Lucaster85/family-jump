import { createHash } from "node:crypto";
import { and, asc, desc, eq, inArray, max } from "drizzle-orm";
import { z } from "zod";
import { audit, type AuditActor } from "../audit";
import { nowUtc } from "../dates";
import type { DbExecutor, Transaction } from "../db/client";
import { consentSignatures, legalDocumentVersions, legalDocuments } from "../db/schema";
import { newId } from "../ids";
import { enqueue } from "../jobs/enqueue";
import { richTextSchema } from "../web/richtext";
import { LEGAL_KINDS, PUBLIC_LEGAL_PATHS, type LegalKind } from "./kinds";

/**
 * Textos legales versionados (plan de la etapa 2, paso C3). Un documento tiene como mucho un
 * borrador; publicar lo vuelve vigente y retira el anterior. Una versión publicada no se edita ni se
 * borra; la primera siempre exige firmar (K7).
 */

export class LegalError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "LegalError";
  }
}

export const LEGAL_MAX_LENGTH = 60_000;

/** Texto de un documento legal: el Markdown acotado de la web, sin HTML. */
export const legalContentSchema = richTextSchema(LEGAL_MAX_LENGTH).refine(
  (value) => !/<\s*\/?\s*[a-z!][^>]*>/i.test(value),
  "El texto no puede tener código HTML: usá negrita, cursiva, listas y links.",
);

export const legalDocumentSettingsSchema = z.object({
  name: z.string().trim().min(1, "Falta el nombre").max(120),
  /** Días que vale una firma (1 a 3.650); `null` = no vence. */
  validityDays: z.number().int().min(1).max(3650).nullable(),
});

export function hashText(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export type LegalDocumentRow = typeof legalDocuments.$inferSelect;
export type LegalVersionRow = typeof legalDocumentVersions.$inferSelect;

export async function requireLegalDocument(db: DbExecutor, id: string): Promise<LegalDocumentRow> {
  const [row] = await db.select().from(legalDocuments).where(eq(legalDocuments.id, id)).limit(1);
  if (!row) throw new LegalError("legal_not_found", "Ese texto legal no existe.");
  return row;
}

export async function getLegalDocumentByKind(db: DbExecutor, kind: LegalKind) {
  const [row] = await db
    .select()
    .from(legalDocuments)
    .where(eq(legalDocuments.kind, kind))
    .limit(1);
  return row ?? null;
}

/** La versión vigente (publicada) de un documento, o `null`. */
export async function getPublishedVersion(db: DbExecutor, legalDocumentId: string) {
  const [row] = await db
    .select()
    .from(legalDocumentVersions)
    .where(
      and(
        eq(legalDocumentVersions.legalDocumentId, legalDocumentId),
        eq(legalDocumentVersions.status, "published"),
      ),
    )
    .limit(1);
  return row ?? null;
}

async function getDraft(db: DbExecutor, legalDocumentId: string) {
  const [row] = await db
    .select()
    .from(legalDocumentVersions)
    .where(
      and(
        eq(legalDocumentVersions.legalDocumentId, legalDocumentId),
        eq(legalDocumentVersions.status, "draft"),
      ),
    )
    .limit(1);
  return row ?? null;
}

async function nextNumber(db: DbExecutor, legalDocumentId: string): Promise<number> {
  const [row] = await db
    .select({ value: max(legalDocumentVersions.versionNumber) })
    .from(legalDocumentVersions)
    .where(eq(legalDocumentVersions.legalDocumentId, legalDocumentId));
  return (row?.value ?? 0) + 1;
}

/** Crea el borrador (con el número siguiente) o actualiza el que ya hay. */
export async function saveLegalDraft(db: DbExecutor, legalDocumentId: string, content: string) {
  await requireLegalDocument(db, legalDocumentId);
  const draft = await getDraft(db, legalDocumentId);
  if (draft) {
    await db
      .update(legalDocumentVersions)
      .set({ content })
      .where(eq(legalDocumentVersions.id, draft.id));
    return { id: draft.id, versionNumber: draft.versionNumber };
  }
  const id = newId();
  const versionNumber = await nextNumber(db, legalDocumentId);
  await db.insert(legalDocumentVersions).values({
    id,
    legalDocumentId,
    versionNumber,
    content,
    status: "draft",
    requiresResign: true,
  });
  return { id, versionNumber };
}

/** "Volver al texto publicado": copia el texto vigente al borrador (los borradores no se borran). */
export async function resetLegalDraft(db: DbExecutor, legalDocumentId: string) {
  const published = await getPublishedVersion(db, legalDocumentId);
  if (!published) throw new LegalError("nothing_published", "Todavía no hay un texto publicado.");
  return saveLegalDraft(db, legalDocumentId, published.content);
}

/**
 * Publica el borrador: pasa a ser la versión vigente, la anterior queda retirada y se registra en la
 * auditoría, todo en la misma transacción. La primera versión siempre exige firmar.
 */
export async function publishLegalVersion(
  tx: Transaction,
  params: {
    legalDocumentId: string;
    requiresResign: boolean;
    changeNote: string;
    actor: AuditActor;
    actorId: string | null;
    /**
     * Si hay proveedor de email: avisar a quienes firmaron una versión anterior (solo en los textos que
     * se firman y si la versión exige volver a firmar). Se encola en la misma transacción.
     */
    notifySigners?: boolean;
  },
) {
  const document = await requireLegalDocument(tx, params.legalDocumentId);
  // Bloquea el documento: dos publicaciones a la vez no dejan dos versiones vigentes.
  await tx
    .select({ id: legalDocuments.id })
    .from(legalDocuments)
    .where(eq(legalDocuments.id, document.id))
    .for("update");
  const draft = await getDraft(tx, document.id);
  if (!draft) throw new LegalError("no_draft", "No hay cambios para publicar.");
  const previous = await getPublishedVersion(tx, document.id);
  const requiresResign = previous ? params.requiresResign : true;
  const now = nowUtc();
  if (previous)
    await tx
      .update(legalDocumentVersions)
      .set({ status: "retired" })
      .where(eq(legalDocumentVersions.id, previous.id));
  await tx
    .update(legalDocumentVersions)
    .set({
      status: "published",
      requiresResign,
      changeNote: params.changeNote || null,
      contentHash: hashText(draft.content),
      publishedAt: now,
      publishedBy: params.actorId,
    })
    .where(eq(legalDocumentVersions.id, draft.id));
  if (params.notifySigners && previous && requiresResign && document.requiresSignature)
    await enqueue(
      tx,
      "consents.notify-new-version",
      { versionId: draft.id, afterCustomerId: null },
      { dedupeKey: `notify:${draft.id}:start` },
    );
  await audit(tx, {
    actor: params.actor,
    action: "legal.version_published",
    entityType: "legal_document",
    entityId: document.id,
    before: previous ? { versionNumber: previous.versionNumber } : null,
    after: { versionNumber: draft.versionNumber, requiresResign, kind: document.kind },
    reason: params.changeNote || null,
  });
  return { versionId: draft.id, versionNumber: draft.versionNumber, requiresResign };
}

/** Cambia nombre y vigencia. No cambia las firmas ya hechas (su vencimiento se fijó al firmar). */
export async function updateLegalDocumentSettings(
  tx: Transaction,
  legalDocumentId: string,
  settings: z.infer<typeof legalDocumentSettingsSchema>,
  actor: AuditActor,
) {
  const document = await requireLegalDocument(tx, legalDocumentId);
  await tx
    .update(legalDocuments)
    .set({ name: settings.name, validityDays: settings.validityDays })
    .where(eq(legalDocuments.id, legalDocumentId));
  await audit(tx, {
    actor,
    action: "legal.settings_changed",
    entityType: "legal_document",
    entityId: legalDocumentId,
    before: { name: document.name, validityDays: document.validityDays },
    after: settings,
  });
}

export interface LegalDocumentSummary {
  id: string;
  kind: LegalKind;
  name: string;
  requiresSignature: boolean;
  validityDays: number | null;
  published: { versionNumber: number; publishedAt: Date | null } | null;
  hasDraft: boolean;
}

/** Los documentos de los tipos pedidos, con su versión vigente y si tienen borrador. */
export async function listLegalDocuments(
  db: DbExecutor,
  kinds: readonly LegalKind[] = LEGAL_KINDS,
): Promise<LegalDocumentSummary[]> {
  if (kinds.length === 0) return [];
  const documents = await db
    .select()
    .from(legalDocuments)
    .where(inArray(legalDocuments.kind, [...kinds]));
  const versions = await db
    .select({
      legalDocumentId: legalDocumentVersions.legalDocumentId,
      versionNumber: legalDocumentVersions.versionNumber,
      status: legalDocumentVersions.status,
      publishedAt: legalDocumentVersions.publishedAt,
    })
    .from(legalDocumentVersions)
    .where(inArray(legalDocumentVersions.status, ["draft", "published"]));
  const order = (kind: string) => LEGAL_KINDS.indexOf(kind as LegalKind);
  return documents
    .sort((a, b) => order(a.kind) - order(b.kind))
    .map((document) => {
      const own = versions.filter((v) => v.legalDocumentId === document.id);
      const published = own.find((v) => v.status === "published");
      return {
        id: document.id,
        kind: document.kind as LegalKind,
        name: document.name,
        requiresSignature: document.requiresSignature,
        validityDays: document.validityDays,
        published: published
          ? { versionNumber: published.versionNumber, publishedAt: published.publishedAt }
          : null,
        hasDraft: own.some((v) => v.status === "draft"),
      };
    });
}

/** Un documento con su borrador, su versión vigente y su historial (sin el borrador). */
export async function getLegalDocumentDetail(db: DbExecutor, id: string) {
  const [document] = await db
    .select()
    .from(legalDocuments)
    .where(eq(legalDocuments.id, id))
    .limit(1);
  if (!document) return null;
  const versions = await db
    .select()
    .from(legalDocumentVersions)
    .where(eq(legalDocumentVersions.legalDocumentId, id))
    .orderBy(desc(legalDocumentVersions.versionNumber));
  return {
    document,
    draft: versions.find((v) => v.status === "draft") ?? null,
    published: versions.find((v) => v.status === "published") ?? null,
    history: versions.filter((v) => v.status !== "draft"),
  };
}

/** Las versiones de un documento, de la más vieja a la más nueva (para la regla de cobertura). */
export async function listPublishedVersions(db: DbExecutor, legalDocumentId: string) {
  return db
    .select({
      id: legalDocumentVersions.id,
      versionNumber: legalDocumentVersions.versionNumber,
      requiresResign: legalDocumentVersions.requiresResign,
      status: legalDocumentVersions.status,
    })
    .from(legalDocumentVersions)
    .where(
      and(
        eq(legalDocumentVersions.legalDocumentId, legalDocumentId),
        inArray(legalDocumentVersions.status, ["published", "retired"]),
      ),
    )
    .orderBy(asc(legalDocumentVersions.versionNumber));
}

/** Enlaces del pie a los textos que se aceptan en la web (solo los que tienen versión publicada). */
export async function publicLegalLinks(db: DbExecutor): Promise<{ label: string; href: string }[]> {
  const kinds = Object.keys(PUBLIC_LEGAL_PATHS) as LegalKind[];
  const documents = await listLegalDocuments(db, kinds);
  return documents
    .filter((document) => document.published)
    .map((document) => ({ label: document.name, href: PUBLIC_LEGAL_PATHS[document.kind]! }));
}

/** El texto vigente de un tipo, para mostrarlo en la web. `null` si no hay versión publicada. */
export async function getPublicLegalText(db: DbExecutor, kind: LegalKind) {
  const document = await getLegalDocumentByKind(db, kind);
  if (!document) return null;
  const version = await getPublishedVersion(db, document.id);
  if (!version) return null;
  return {
    name: document.name,
    versionNumber: version.versionNumber,
    publishedAt: version.publishedAt,
    content: version.content,
  };
}

/** Las versiones vigentes de los textos que se aceptan en la web (términos y privacidad). */
export async function publishedAcceptanceVersions(db: DbExecutor) {
  const documents = await db
    .select()
    .from(legalDocuments)
    .where(inArray(legalDocuments.kind, Object.keys(PUBLIC_LEGAL_PATHS)));
  const result: { kind: LegalKind; name: string; versionId: string; href: string }[] = [];
  for (const document of documents) {
    const version = await getPublishedVersion(db, document.id);
    if (version)
      result.push({
        kind: document.kind as LegalKind,
        name: document.name,
        versionId: version.id,
        href: PUBLIC_LEGAL_PATHS[document.kind as LegalKind]!,
      });
  }
  return result.sort((a, b) => LEGAL_KINDS.indexOf(a.kind) - LEGAL_KINDS.indexOf(b.kind));
}

/**
 * Los textos que se aceptan en la web (términos y privacidad) que el cliente todavía no aceptó en su
 * versión mínima (la última que exige volver a aceptar). Se le piden al entrar a su cuenta.
 */
export async function pendingAcceptances(db: DbExecutor, customerId: string) {
  const published = await publishedAcceptanceVersions(db);
  const pending: typeof published = [];
  for (const entry of published) {
    const [document] = await db
      .select({ id: legalDocuments.id })
      .from(legalDocuments)
      .where(eq(legalDocuments.kind, entry.kind))
      .limit(1);
    const versions = await listPublishedVersions(db, document.id);
    const required = versions.filter((v) => v.requiresResign).map((v) => v.versionNumber);
    const minimum = required.length ? Math.max(...required) : 1;
    const accepted = await db
      .select({ versionNumber: legalDocumentVersions.versionNumber })
      .from(consentSignatures)
      .innerJoin(
        legalDocumentVersions,
        eq(legalDocumentVersions.id, consentSignatures.legalDocumentVersionId),
      )
      .where(
        and(
          eq(consentSignatures.customerId, customerId),
          eq(consentSignatures.legalDocumentId, document.id),
        ),
      );
    if (!accepted.some((row) => row.versionNumber >= minimum)) pending.push(entry);
  }
  return pending;
}
