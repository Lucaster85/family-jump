"use server";

import { and, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import {
  SignatureImageError,
  createSigningPass,
  getLegalDocumentByKind,
  getPublishedVersion,
  processSignatureImage,
  signWithPass,
  verifySigningPass,
} from "@/core/consents";
import { DOCUMENT_TYPES } from "@/core/customers/normalize";
import { nowUtc } from "@/core/dates";
import { consentSignatures, customerParticipants, customers } from "@/core/db/schema";
import { getEnv } from "@/core/env";
import { getStorage } from "@/core/storage";
import { defineAction } from "@/modules/_shared/action";
import { getActionRuntime } from "@/modules/_shared/runtime";
import { ActionError } from "@/modules/_shared/errors";
import { endCurrentOperator, getCurrentDevice } from "@/modules/staff-auth/server";
import { asAction } from "../errors";
import { clearSigningCookie, readSigningCookie, setSigningCookie } from "../signing-cookie";

/**
 * Firmas desde el sistema interno y la tablet del local (plan de la etapa 2, paso C4).
 *
 * La firma en la tablet (K13): recepción elige en la ficha a quién cubre y toca "Firmar en esta
 * tablet"; el puesto cierra al operador y queda en una pantalla sin menú (`/firma`) que solo sirve con
 * el pase de ESE puesto. Al terminar, vuelve a pedir el PIN.
 */

const id = z.string().length(26);
const secret = () => getEnv().STAFF_SESSION_SECRET;

/** Arma el pase de firma en este puesto y le pasa la tablet al cliente (cierra al operador). */
export const startTabletSigningAction = defineAction({
  name: "consents.startTabletSigning",
  access: { kind: "staff", permission: "consents.collect" },
  input: z.object({ customerId: id, participantIds: z.array(id).min(1).max(20) }),
  handler: async ({ customerId, participantIds }, { db, session, actorId }) =>
    asAction(async () => {
      if (!session || session.method !== "pin" || !session.deviceId)
        throw new ActionError(
          "not_a_station",
          "La firma en la tablet se toma desde un puesto del local, operando con PIN.",
        );
      const document = await getLegalDocumentByKind(db, "jump_waiver");
      const version = document ? await getPublishedVersion(db, document.id) : null;
      if (!version)
        throw new ActionError(
          "nothing_to_sign",
          "Todavía no hay un deslinde publicado: lo publica el admin desde Textos legales.",
        );
      const [customer] = await db
        .select({ id: customers.id })
        .from(customers)
        .where(
          and(
            eq(customers.id, customerId),
            isNull(customers.mergedIntoId),
            isNull(customers.archivedAt),
          ),
        )
        .limit(1);
      if (!customer) throw new ActionError("customer_not_found", "Esa ficha ya no existe.");
      const ids = [...new Set(participantIds)];
      const family = await db
        .select({ id: customerParticipants.participantId })
        .from(customerParticipants)
        .where(
          and(
            eq(customerParticipants.customerId, customerId),
            inArray(customerParticipants.participantId, ids),
          ),
        );
      if (family.length !== ids.length)
        throw new ActionError(
          "participant_not_found",
          "Alguna de las personas no es de esta familia.",
        );

      const { token } = createSigningPass(
        secret(),
        {
          customerId,
          participantIds: ids,
          versionId: version.id,
          deviceId: session.deviceId,
          startedBy: actorId!,
        },
        nowUtc(),
      );
      await setSigningCookie(token);
      await endCurrentOperator();
      return { redirectTo: "/firma" };
    }),
});

/**
 * La firma en la tablet. Es pública (el operador ya se cerró), pero no sirve sin el pase de ESTE puesto:
 * se verifica el pase y el dispositivo antes de todo. Un pase sirve una sola vez.
 */
export const signOnTabletAction = defineAction({
  name: "consents.signOnTablet",
  access: { kind: "public" },
  rateLimit: { limit: 30, windowSeconds: 15 * 60 },
  input: z.object({
    signature: z.string().min(1).max(500_000),
    accepted: z.literal(true, { error: "Tenés que leer y aceptar el texto." }),
    signerDocument: z
      .object({
        documentType: z.enum(DOCUMENT_TYPES),
        documentNumber: z.string().trim().max(30),
      })
      .optional(),
  }),
  handler: async ({ signature, signerDocument }, { db, clientIp }) => {
    const device = await getCurrentDevice();
    const pass = verifySigningPass(secret(), await readSigningCookie(), device?.id, nowUtc());
    if (!pass)
      throw new ActionError(
        "pass_invalid",
        "Esta firma ya no está habilitada. Pedile a recepción que la vuelva a iniciar.",
      );
    let image: Buffer;
    try {
      image = await processSignatureImage(signature);
    } catch (error) {
      if (error instanceof SignatureImageError) throw new ActionError(error.code, error.message);
      throw error;
    }
    const userAgent = (await getActionRuntime().getUserAgent?.()) ?? "";
    const result = await asAction(() =>
      signWithPass(db as never, pass, {
        imagePng: image,
        signerDocument: signerDocument?.documentNumber ? signerDocument : null,
        ip: clientIp,
        userAgent,
      }),
    );
    await clearSigningCookie();
    return { signatureId: result.signatureId };
  },
});

/** "Cancelar" en la tablet: el pase deja de servir y el puesto vuelve a pedir el PIN. */
export const cancelTabletSigningAction = defineAction({
  name: "consents.cancelTabletSigning",
  access: { kind: "public" },
  rateLimit: { limit: 30, windowSeconds: 15 * 60 },
  input: z.object({}),
  handler: async () => {
    await clearSigningCookie();
  },
});

/** Enlace firmado (5 minutos) al PDF de una firma, para el personal. */
export const getConsentPdfUrlForStaffAction = defineAction({
  name: "consents.pdfUrlForStaff",
  access: { kind: "staff", permission: "customers.view" },
  module: "consents",
  input: z.object({ signatureId: id }),
  handler: async ({ signatureId }, { db }) => {
    const [row] = await db
      .select({ pdfKey: consentSignatures.pdfKey, pdfStatus: consentSignatures.pdfStatus })
      .from(consentSignatures)
      .where(eq(consentSignatures.id, signatureId))
      .limit(1);
    if (!row) throw new ActionError("not_found", "Esa firma no existe.");
    if (row.pdfStatus === "not_required")
      throw new ActionError("no_pdf", "Es una aceptación sin firma: no tiene PDF.");
    if (row.pdfStatus !== "ready" || !row.pdfKey)
      throw new ActionError("pdf_pending", "Se está generando, probá en un minuto.");
    return { url: await getStorage().getPrivateSignedUrl(row.pdfKey) };
  },
});
