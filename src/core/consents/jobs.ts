import { eq } from "drizzle-orm";
import { z } from "zod";
import { DEFAULT_TIME_ZONE, formatDateTime } from "../dates";
import type { Database, DbExecutor } from "../db/client";
import {
  consentSignatureParticipants,
  consentSignatures,
  customers,
  legalDocumentVersions,
  legalDocuments,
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
