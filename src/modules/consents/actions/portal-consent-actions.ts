"use server";

import { z } from "zod";
import {
  SignatureImageError,
  findCustomerSignature,
  processSignatureImage,
  recordSignature,
} from "@/core/consents";
import { DOCUMENT_TYPES } from "@/core/customers/normalize";
import { findMyCustomer } from "@/core/customers";
import type { DbExecutor } from "@/core/db/client";
import { getStorage } from "@/core/storage";
import { defineAction } from "@/modules/_shared/action";
import { ActionError } from "@/modules/_shared/errors";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { asAction } from "../errors";

/**
 * Firmar desde el celular y descargar lo firmado (plan de la etapa 2, paso C6). Autorizan por
 * pertenencia: solo la ficha de la cuenta de la sesión y sus chicos.
 */

const id = z.string().length(26);

async function mine(db: DbExecutor, userId: string | null) {
  const customer = userId ? await findMyCustomer(db, userId) : null;
  if (!customer) throw new ActionError("profile_incomplete", "Primero completá tus datos.");
  return customer;
}

export const signMyConsentAction = defineAction({
  name: "portal.signConsent",
  access: { kind: "customer" },
  module: "consents",
  rateLimit: { limit: 10, windowSeconds: 60 },
  transactional: true,
  idempotent: true,
  input: z.object({
    versionId: id,
    participantIds: z.array(id).min(1, "Elegí a quién cubre la firma").max(20),
    signature: z.string().min(1).max(500_000),
    accepted: z.literal(true, { error: "Tenés que leer y aceptar el texto." }),
    signerDocument: z
      .object({ documentType: z.enum(DOCUMENT_TYPES), documentNumber: z.string().trim().max(30) })
      .optional(),
  }),
  handler: ({ versionId, participantIds, signature, signerDocument }, { db, actorId, clientIp }) =>
    asAction(async () => {
      const me = await mine(db, actorId);
      let image: Buffer;
      try {
        image = await processSignatureImage(signature);
      } catch (error) {
        if (error instanceof SignatureImageError) throw new ActionError(error.code, error.message);
        throw error;
      }
      const { id: signatureId } = await recordSignature(db, {
        customerId: me.id,
        versionId,
        participantIds,
        signerDocument: signerDocument?.documentNumber ? signerDocument : null,
        channel: "web",
        imagePng: image,
        ip: clientIp,
        userAgent: (await getActionRuntime().getUserAgent?.()) ?? "",
      });
      return { signatureId };
    }),
});

/** Enlace firmado (5 minutos) al PDF de una firma propia. */
export const getMyConsentPdfUrlAction = defineAction({
  name: "portal.consentPdfUrl",
  access: { kind: "customer" },
  module: "consents",
  rateLimit: { limit: 30, windowSeconds: 60 },
  input: z.object({ signatureId: id }),
  handler: async ({ signatureId }, { db, actorId }) => {
    const me = await mine(db, actorId);
    const signature = await findCustomerSignature(db, me.id, signatureId);
    if (!signature) throw new ActionError("not_found", "Esa firma no existe.");
    if (signature.pdfStatus === "not_required")
      throw new ActionError("no_pdf", "Es una aceptación sin firma: no tiene PDF.");
    if (signature.pdfStatus !== "ready" || !signature.pdfKey)
      throw new ActionError("pdf_pending", "Se está generando, probá en un minuto.");
    return { url: await getStorage().getPrivateSignedUrl(signature.pdfKey) };
  },
});
