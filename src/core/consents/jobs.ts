import { and, asc, eq, gt, isNotNull, isNull, lt, or } from "drizzle-orm";
import { z } from "zod";
import { DEFAULT_TIME_ZONE, formatDateTime } from "../dates";
import type { Database, DbExecutor } from "../db/client";
import {
  consentSignatureParticipants,
  consentSignatures,
  customers,
  legalDocumentVersions,
  legalDocuments,
  notificationsLog,
} from "../db/schema";
import { withTransaction } from "../db/transaction";
import { sendEmail } from "../email/send";
import { businessTimeZone } from "../hours/time-zone";
import { enqueue } from "../jobs/enqueue";
import { registerJobHandler } from "../jobs/registry";
import type { StorageProvider } from "../providers/storage";
import { getSetting } from "../settings/service";
import { renderConsentPdf } from "./pdf";
import {
  CHANNEL_LABELS,
  EMAIL_COPY_JOB,
  PDF_MAX_ATTEMPTS,
  RENDER_PDF_JOB,
  type SignatureChannel,
} from "./signatures";

/**
 * Tareas de las firmas (paso C4):
 * - `consents.render-pdf`: sube la imagen de la firma y el PDF al espacio privado y, en UN solo cambio,
 *   guarda sus claves, marca el PDF listo y borra la imagen de la base (K9). Se puede repetir: usa
 *   siempre las mismas claves y, si ya está listo, no hace nada.
 * - `consents.email-copy`: manda la copia con el PDF adjunto (solo si hay proveedor de email, K12).
 */

const formatBirth = (date: string) => date.split("-").reverse().join("/");

export const signatureKeys = (signatureId: string) => ({
  image: `consents/${signatureId}/signature.png`,
  pdf: `consents/${signatureId}/consent.pdf`,
});

export interface ConsentJobDeps {
  storage: () => Pick<StorageProvider, "putPrivate">;
  /** ¿Hay proveedor de email? Sin él, la copia no se encola y el PDF se descarga. */
  emailEnabled: () => boolean;
}

/** Arma y sube el PDF de una firma. Devuelve si quedó lista ahora. */
export async function renderSignaturePdf(
  db: DbExecutor,
  signatureId: string,
  deps: Pick<ConsentJobDeps, "storage">,
): Promise<boolean> {
  const [row] = await db
    .select({
      signature: consentSignatures,
      version: legalDocumentVersions,
      document: legalDocuments,
    })
    .from(consentSignatures)
    .innerJoin(
      legalDocumentVersions,
      eq(legalDocumentVersions.id, consentSignatures.legalDocumentVersionId),
    )
    .innerJoin(legalDocuments, eq(legalDocuments.id, consentSignatures.legalDocumentId))
    .where(eq(consentSignatures.id, signatureId))
    .limit(1);
  if (!row) return false;
  const { signature, version, document } = row;
  if (signature.pdfStatus === "ready" || signature.pdfStatus === "not_required") return false;
  if (!signature.signatureData) throw new Error("La firma no tiene imagen para armar el PDF.");

  const covered = await db
    .select()
    .from(consentSignatureParticipants)
    .where(eq(consentSignatureParticipants.consentSignatureId, signature.id));
  const timeZone = await businessTimeZone(db).catch(() => DEFAULT_TIME_ZONE);
  const businessName = (await getSetting("business.identity")).name;
  const image = Buffer.from(signature.signatureData, "base64");
  const covers = covered.map(
    (entry) =>
      `${entry.participantFirstName} ${entry.participantLastName}` +
      (entry.participantBirthDate ? ` (nació el ${formatBirth(entry.participantBirthDate)})` : ""),
  );
  if (signature.anonymousCount > 0)
    covers.push(
      `${signature.anonymousCount} ${signature.anonymousCount === 1 ? "saltador" : "saltadores"} sin identificar`,
    );
  const pdf = await renderConsentPdf({
    businessName,
    documentName: document.name,
    versionNumber: version.versionNumber,
    publishedAt: version.publishedAt
      ? formatDateTime(version.publishedAt, timeZone).slice(0, 10)
      : "",
    content: version.content,
    signerName: `${signature.signerFirstName} ${signature.signerLastName}`,
    signerDocument: signature.signerDocumentNumber
      ? `${(signature.signerDocumentType ?? "dni").toUpperCase()} ${signature.signerDocumentNumber}`
      : "",
    covers,
    signedAtText: formatDateTime(signature.signedAt, timeZone),
    channelText: CHANNEL_LABELS[signature.channel as SignatureChannel] ?? signature.channel,
    ip: signature.ip ?? "",
    userAgent: signature.userAgent ?? "",
    hash: signature.contentHash,
    signaturePng: image,
  });

  // Primero los archivos (servicio externo), afuera de cualquier transacción; después, un solo cambio.
  const keys = signatureKeys(signature.id);
  const storage = deps.storage();
  await storage.putPrivate(keys.image, image, { contentType: "image/png" });
  await storage.putPrivate(keys.pdf, Buffer.from(pdf), { contentType: "application/pdf" });
  await db
    .update(consentSignatures)
    .set({ signatureKey: keys.image, pdfKey: keys.pdf, pdfStatus: "ready", signatureData: null })
    .where(eq(consentSignatures.id, signature.id));
  return true;
}

/** Encola el email con la copia y marca que se mandó, en una sola transacción. */
export async function queueSignatureCopy(db: Database, signatureId: string): Promise<boolean> {
  return withTransaction(
    async (tx) => {
      const [row] = await tx
        .select({
          signature: consentSignatures,
          version: legalDocumentVersions,
          document: legalDocuments,
          email: customers.email,
        })
        .from(consentSignatures)
        .innerJoin(customers, eq(customers.id, consentSignatures.customerId))
        .innerJoin(
          legalDocumentVersions,
          eq(legalDocumentVersions.id, consentSignatures.legalDocumentVersionId),
        )
        .innerJoin(legalDocuments, eq(legalDocuments.id, consentSignatures.legalDocumentId))
        .where(eq(consentSignatures.id, signatureId))
        .for("update")
        .limit(1);
      if (!row || row.signature.emailedAt || row.signature.pdfStatus !== "ready" || !row.email)
        return false;
      const timeZone = await businessTimeZone(tx).catch(() => DEFAULT_TIME_ZONE);
      await sendEmail(
        tx,
        "consent-copy",
        row.email,
        {
          name: row.signature.signerFirstName,
          documentName: row.document.name,
          versionNumber: row.version.versionNumber,
          signedAtText: formatDateTime(row.signature.signedAt, timeZone),
        },
        { type: "consent_signature", id: row.signature.id },
        {
          attachments: [
            {
              filename: "consentimiento.pdf",
              storageKey: row.signature.pdfKey!,
              contentType: "application/pdf",
            },
          ],
        },
      );
      await tx
        .update(consentSignatures)
        .set({ emailedAt: new Date() })
        .where(eq(consentSignatures.id, row.signature.id));
      return true;
    },
    { db },
  );
}

const signaturePayload = z.object({ signatureId: z.string().length(26) });

export function registerConsentJobHandlers(deps: ConsentJobDeps): void {
  registerJobHandler(RENDER_PDF_JOB, signaturePayload, async ({ signatureId }, { db, attempt }) => {
    try {
      const done = await renderSignaturePdf(db, signatureId, deps);
      if (done && deps.emailEnabled())
        await enqueue(db, EMAIL_COPY_JOB, { signatureId }, { dedupeKey: `copy:${signatureId}` });
    } catch (error) {
      // Agotados los intentos, queda marcado: el personal lo ve y el error queda registrado.
      if (attempt >= PDF_MAX_ATTEMPTS)
        await db
          .update(consentSignatures)
          .set({ pdfStatus: "failed" })
          .where(eq(consentSignatures.id, signatureId));
      throw error;
    }
  });

  registerJobHandler(EMAIL_COPY_JOB, signaturePayload, async ({ signatureId }, { db }) => {
    if (!deps.emailEnabled()) return;
    await queueSignatureCopy(db as Database, signatureId);
  });
}

export const NOTIFY_NEW_VERSION_JOB = "consents.notify-new-version";
const NOTIFY_BATCH = 100;

/**
 * Avisa por email a quienes firmaron una versión anterior de un texto que ahora exige volver a firmar.
 * Va por tandas de 100 clientes (la siguiente se encola al terminar) y no repite a quien ya se le
 * avisó de esta versión: se puede correr dos veces sin daño.
 */
export async function notifyNewVersionBatch(
  db: Database,
  params: { versionId: string; afterCustomerId: string | null; signUrl: string; now: Date },
): Promise<{ notified: number; next: string | null }> {
  const [row] = await db
    .select({ version: legalDocumentVersions, document: legalDocuments })
    .from(legalDocumentVersions)
    .innerJoin(legalDocuments, eq(legalDocuments.id, legalDocumentVersions.legalDocumentId))
    .where(eq(legalDocumentVersions.id, params.versionId))
    .limit(1);
  if (!row || row.version.status !== "published" || !row.version.requiresResign)
    return { notified: 0, next: null };

  // Clientes con alguna firma vigente de una versión anterior, por orden de identificador.
  const candidates = await db
    .selectDistinct({ id: customers.id, email: customers.email, firstName: customers.firstName })
    .from(consentSignatures)
    .innerJoin(customers, eq(customers.id, consentSignatures.customerId))
    .innerJoin(
      legalDocumentVersions,
      eq(legalDocumentVersions.id, consentSignatures.legalDocumentVersionId),
    )
    .where(
      and(
        eq(consentSignatures.legalDocumentId, row.document.id),
        lt(legalDocumentVersions.versionNumber, row.version.versionNumber),
        or(isNull(consentSignatures.expiresAt), gt(consentSignatures.expiresAt, params.now)),
        isNotNull(customers.email),
        isNull(customers.mergedIntoId),
        params.afterCustomerId ? gt(customers.id, params.afterCustomerId) : undefined,
      ),
    )
    .orderBy(asc(customers.id))
    .limit(NOTIFY_BATCH);
  if (candidates.length === 0) return { notified: 0, next: null };

  const already = new Set(
    (
      await db
        .select({ recipient: notificationsLog.recipient })
        .from(notificationsLog)
        .where(
          and(
            eq(notificationsLog.template, "consent-new-version"),
            eq(notificationsLog.relatedId, params.versionId),
          ),
        )
    ).map((entry) => entry.recipient),
  );
  let notified = 0;
  await withTransaction(
    async (tx) => {
      for (const candidate of candidates) {
        if (!candidate.email || already.has(candidate.email)) continue;
        await sendEmail(
          tx,
          "consent-new-version",
          candidate.email,
          { name: candidate.firstName, documentName: row.document.name, signUrl: params.signUrl },
          { type: "legal_document_version", id: params.versionId },
        );
        notified += 1;
      }
    },
    { db },
  );
  return {
    notified,
    next: candidates.length === NOTIFY_BATCH ? candidates.at(-1)!.id : null,
  };
}

export function registerNewVersionNotifier(deps: { appUrl: () => string }): void {
  registerJobHandler(
    NOTIFY_NEW_VERSION_JOB,
    z.object({
      versionId: z.string().length(26),
      afterCustomerId: z.string().length(26).nullable(),
    }),
    async ({ versionId, afterCustomerId }, { db, now }) => {
      const signUrl = new URL("/cuenta/consentimiento", deps.appUrl()).toString();
      const result = await notifyNewVersionBatch(db as Database, {
        versionId,
        afterCustomerId,
        signUrl,
        now,
      });
      if (result.next)
        await enqueue(
          db,
          NOTIFY_NEW_VERSION_JOB,
          { versionId, afterCustomerId: result.next },
          { dedupeKey: `notify:${versionId}:${result.next}` },
        );
    },
  );
}
