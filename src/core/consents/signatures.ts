import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { nowUtc } from "../dates";
import type { DbExecutor } from "../db/client";
import {
  consentSignatureParticipants,
  consentSignatures,
  customerParticipants,
  customers,
  legalDocumentVersions,
  legalDocuments,
  participants,
} from "../db/schema";
import { newId } from "../ids";
import { enqueue } from "../jobs/enqueue";
import {
  normalizeDocument,
  isValidDocument,
  DOCUMENT_HINTS,
  type DocumentType,
} from "../customers/normalize";
import { CustomerError } from "../customers/service";
import { coverageOf, type Coverage } from "./coverage";
import { sha256Hex, signatureHash } from "./hash";
import { LegalError, listPublishedVersions } from "./legal";
import type { LegalKind } from "./kinds";

/**
 * Firmas y aceptaciones (plan de la etapa 2, paso C4). `recordSignature` es la ÚNICA forma de guardar
 * una firma: la usan todos los canales (tablet, celular y, más adelante, el enlace del contingente).
 */

export type SignatureChannel = "web" | "checkin_tablet" | "group_link";
export const MAX_PARTICIPANTS_PER_SIGNATURE = 20;
export const RENDER_PDF_JOB = "consents.render-pdf";
export const EMAIL_COPY_JOB = "consents.email-copy";
export const PDF_MAX_ATTEMPTS = 5;

export const CHANNEL_LABELS: Record<SignatureChannel, string> = {
  web: "Desde la web",
  checkin_tablet: "Tablet de recepción",
  group_link: "Enlace del grupo",
};

export interface RecordSignatureParams {
  customerId: string;
  /** La versión que vio la persona: tiene que ser la vigente. */
  versionId: string;
  participantIds: string[];
  /** Si a la ficha le falta el documento del firmante, se pide una vez y queda guardado. */
  signerDocument?: { documentType: DocumentType; documentNumber: string } | null;
  channel: SignatureChannel;
  /** PNG ya validado (`processSignatureImage`); `null` en una aceptación sin firma. */
  imagePng: Buffer | null;
  ip: string;
  userAgent: string;
  bookingId?: string | null;
  organizationId?: string | null;
  anonymousCount?: number;
  now?: Date;
}

/**
 * Guarda una firma dentro de la transacción de la acción: la firma, a quiénes cubre (con la copia de sus
 * datos) y la tarea que arma el PDF. Si algo falla, no queda nada (`09`, 2.8).
 */
export async function recordSignature(tx: DbExecutor, params: RecordSignatureParams) {
  const now = params.now ?? nowUtc();
  const [row] = await tx
    .select({ version: legalDocumentVersions, document: legalDocuments })
    .from(legalDocumentVersions)
    .innerJoin(legalDocuments, eq(legalDocuments.id, legalDocumentVersions.legalDocumentId))
    .where(eq(legalDocumentVersions.id, params.versionId))
    .limit(1);
  if (!row || row.version.status !== "published" || !row.version.contentHash)
    throw new LegalError(
      "version_outdated",
      "El texto cambió mientras lo leías. Volvé a abrirlo para firmar la versión vigente.",
    );
  const { version, document } = row;
  const image = params.imagePng;
  if (document.requiresSignature && !image)
    throw new LegalError("signature_required", "Falta la firma.");
  if (!document.requiresSignature && image)
    throw new LegalError("signature_not_allowed", "Este texto se acepta, no se firma.");

  const ids = [...new Set(params.participantIds)];
  const anonymous = params.anonymousCount ?? 0;
  if (ids.length > MAX_PARTICIPANTS_PER_SIGNATURE)
    throw new LegalError("too_many_participants", "Una firma cubre hasta 20 personas.");
  if (document.requiresSignature && ids.length === 0 && anonymous === 0)
    throw new LegalError("no_participants", "Elegí a quién cubre la firma.");

  const [customer] = await tx
    .select()
    .from(customers)
    .where(
      and(
        eq(customers.id, params.customerId),
        isNull(customers.mergedIntoId),
        isNull(customers.archivedAt),
      ),
    )
    .limit(1);
  if (!customer) throw new CustomerError("customer_not_found", "Esa ficha ya no existe.");

  // El documento del firmante: si la ficha no lo tiene, se pide una sola vez y queda guardado.
  let documentType = customer.documentType as DocumentType | null;
  let documentNumber = customer.documentNumber;
  if (!documentNumber && params.signerDocument?.documentNumber) {
    const normalized = normalizeDocument(params.signerDocument.documentNumber);
    if (!isValidDocument(params.signerDocument.documentType, normalized))
      throw new LegalError("invalid_document", DOCUMENT_HINTS[params.signerDocument.documentType]);
    documentType = params.signerDocument.documentType;
    documentNumber = params.signerDocument.documentNumber;
    await tx
      .update(customers)
      .set({ documentType, documentNumber, documentNormalized: normalized })
      .where(eq(customers.id, customer.id));
  }
  if (document.requiresSignature && !documentNumber)
    throw new LegalError("document_required", "Falta el documento de quien firma.");

  // Cada participante tiene que ser de la familia del firmante.
  const family =
    ids.length === 0
      ? []
      : await tx
          .select({
            id: participants.id,
            firstName: participants.firstName,
            lastName: participants.lastName,
            birthDate: participants.birthDate,
          })
          .from(customerParticipants)
          .innerJoin(participants, eq(participants.id, customerParticipants.participantId))
          .where(
            and(
              eq(customerParticipants.customerId, customer.id),
              inArray(participants.id, ids),
              isNull(participants.archivedAt),
              isNull(participants.mergedIntoId),
            ),
          );
  if (family.length !== ids.length)
    throw new CustomerError(
      "participant_not_found",
      "Alguna de las personas no es de esta familia.",
    );

  const signedAt = now;
  const expiresAt =
    document.requiresSignature && document.validityDays
      ? new Date(signedAt.getTime() + document.validityDays * 86_400_000)
      : null;
  const contentHash = signatureHash({
    documentKind: document.kind,
    versionId: version.id,
    versionNumber: version.versionNumber,
    versionContentHash: version.contentHash!,
    signer: {
      firstName: customer.firstName,
      lastName: customer.lastName,
      documentType: documentType ?? "",
      documentNumber: documentNumber ?? "",
    },
    participants: family,
    anonymousCount: anonymous,
    bookingId: params.bookingId ?? null,
    organizationId: params.organizationId ?? null,
    channel: params.channel,
    signedAt,
    signatureImageSha256: image ? sha256Hex(image) : "",
  });

  const id = newId();
  await tx.insert(consentSignatures).values({
    id,
    legalDocumentVersionId: version.id,
    legalDocumentId: document.id,
    customerId: customer.id,
    signerFirstName: customer.firstName,
    signerLastName: customer.lastName,
    signerDocumentType: documentType,
    signerDocumentNumber: documentNumber,
    organizationId: params.organizationId ?? null,
    bookingId: params.bookingId ?? null,
    anonymousCount: anonymous,
    channel: params.channel,
    signatureData: image ? image.toString("base64") : null,
    pdfStatus: image ? "pending" : "not_required",
    ip: params.ip.slice(0, 64),
    userAgent: params.userAgent.slice(0, 500),
    contentHash,
    signedAt,
    expiresAt,
  });
  if (family.length > 0)
    await tx.insert(consentSignatureParticipants).values(
      family.map((participant) => ({
        consentSignatureId: id,
        participantId: participant.id,
        participantFirstName: participant.firstName,
        participantLastName: participant.lastName,
        participantBirthDate: participant.birthDate,
      })),
    );
  // El PDF se arma en el worker, encolado en la misma transacción: si la firma quedó, sale seguro.
  if (image)
    await enqueue(
      tx,
      RENDER_PDF_JOB,
      { signatureId: id },
      { dedupeKey: `pdf:${id}`, maxAttempts: PDF_MAX_ATTEMPTS },
    );
  return { id, signedAt, expiresAt, contentHash };
}

/** La cobertura de cada participante para un tipo de documento (por defecto, el de saltar). */
export async function coverageFor(
  db: DbExecutor,
  participantIds: string[],
  kind: LegalKind = "jump_waiver",
  options: { now?: Date; bookingId?: string | null } = {},
): Promise<Record<string, Coverage>> {
  const result: Record<string, Coverage> = {};
  if (participantIds.length === 0) return result;
  const [document] = await db
    .select({ id: legalDocuments.id })
    .from(legalDocuments)
    .where(eq(legalDocuments.kind, kind))
    .limit(1);
  const versions = document ? await listPublishedVersions(db, document.id) : [];
  const signatures =
    document && versions.length > 0
      ? await db
          .select({
            participantId: consentSignatureParticipants.participantId,
            versionNumber: legalDocumentVersions.versionNumber,
            signedAt: consentSignatures.signedAt,
            expiresAt: consentSignatures.expiresAt,
            bookingId: consentSignatures.bookingId,
          })
          .from(consentSignatureParticipants)
          .innerJoin(
            consentSignatures,
            eq(consentSignatures.id, consentSignatureParticipants.consentSignatureId),
          )
          .innerJoin(
            legalDocumentVersions,
            eq(legalDocumentVersions.id, consentSignatures.legalDocumentVersionId),
          )
          .where(
            and(
              eq(consentSignatures.legalDocumentId, document.id),
              inArray(consentSignatureParticipants.participantId, participantIds),
            ),
          )
      : [];
  for (const participantId of participantIds)
    result[participantId] = coverageOf({
      versions,
      signatures: signatures.filter((signature) => signature.participantId === participantId),
      now: options.now ?? nowUtc(),
      bookingId: options.bookingId,
    });
  return result;
}

export interface SignatureListItem {
  id: string;
  documentName: string;
  versionNumber: number;
  signedAt: Date;
  expiresAt: Date | null;
  channel: SignatureChannel;
  pdfStatus: string;
  requiresSignature: boolean;
  covers: string[];
  anonymousCount: number;
}

/** Las firmas y aceptaciones que hizo un cliente, de la más nueva a la más vieja. */
export async function listCustomerSignatures(
  db: DbExecutor,
  customerId: string,
): Promise<SignatureListItem[]> {
  const rows = await db
    .select({
      id: consentSignatures.id,
      documentName: legalDocuments.name,
      requiresSignature: legalDocuments.requiresSignature,
      versionNumber: legalDocumentVersions.versionNumber,
      signedAt: consentSignatures.signedAt,
      expiresAt: consentSignatures.expiresAt,
      channel: consentSignatures.channel,
      pdfStatus: consentSignatures.pdfStatus,
      anonymousCount: consentSignatures.anonymousCount,
    })
    .from(consentSignatures)
    .innerJoin(legalDocuments, eq(legalDocuments.id, consentSignatures.legalDocumentId))
    .innerJoin(
      legalDocumentVersions,
      eq(legalDocumentVersions.id, consentSignatures.legalDocumentVersionId),
    )
    .where(eq(consentSignatures.customerId, customerId))
    .orderBy(desc(consentSignatures.signedAt))
    .limit(100);
  if (rows.length === 0) return [];
  const covered = await db
    .select({
      signatureId: consentSignatureParticipants.consentSignatureId,
      firstName: consentSignatureParticipants.participantFirstName,
      lastName: consentSignatureParticipants.participantLastName,
    })
    .from(consentSignatureParticipants)
    .where(
      inArray(
        consentSignatureParticipants.consentSignatureId,
        rows.map((row) => row.id),
      ),
    );
  return rows.map((row) => ({
    ...row,
    channel: row.channel as SignatureChannel,
    covers: covered
      .filter((entry) => entry.signatureId === row.id)
      .map((entry) => `${entry.firstName} ${entry.lastName}`),
  }));
}

/** Una firma de un cliente (para descargar su PDF), o `null` si no es suya. */
export async function findCustomerSignature(
  db: DbExecutor,
  customerId: string,
  signatureId: string,
) {
  const [row] = await db
    .select({
      id: consentSignatures.id,
      pdfKey: consentSignatures.pdfKey,
      pdfStatus: consentSignatures.pdfStatus,
    })
    .from(consentSignatures)
    .where(and(eq(consentSignatures.id, signatureId), eq(consentSignatures.customerId, customerId)))
    .limit(1);
  return row ?? null;
}

/** Lo que muestra la pantalla de firma: el texto vigente, el firmante y a quiénes cubre. */
export async function loadSigningView(
  db: DbExecutor,
  params: { customerId: string; versionId: string; participantIds: string[] },
) {
  const [row] = await db
    .select({ version: legalDocumentVersions, document: legalDocuments })
    .from(legalDocumentVersions)
    .innerJoin(legalDocuments, eq(legalDocuments.id, legalDocumentVersions.legalDocumentId))
    .where(eq(legalDocumentVersions.id, params.versionId))
    .limit(1);
  const [customer] = await db
    .select({
      firstName: customers.firstName,
      lastName: customers.lastName,
      documentNumber: customers.documentNumber,
    })
    .from(customers)
    .where(and(eq(customers.id, params.customerId), isNull(customers.mergedIntoId)))
    .limit(1);
  if (!row || !customer || row.version.status !== "published") return null;
  const covered =
    params.participantIds.length === 0
      ? []
      : await db
          .select({ firstName: participants.firstName, lastName: participants.lastName })
          .from(participants)
          .where(inArray(participants.id, params.participantIds));
  return {
    documentName: row.document.name,
    versionNumber: row.version.versionNumber,
    content: row.version.content,
    signerName: `${customer.firstName} ${customer.lastName}`,
    needsDocument: !customer.documentNumber,
    covers: covered.map((p) => `${p.firstName} ${p.lastName}`),
  };
}
