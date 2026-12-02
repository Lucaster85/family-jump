import type { Database } from "../db/client";
import { runAs } from "../db/actor";
import { withTransaction } from "../db/transaction";
import { runOnce } from "../idempotency";
import type { DocumentType } from "../customers/normalize";
import { recordSignature } from "./signatures";
import type { SigningPass } from "./tablet-pass";

export const TABLET_SIGN_ACTION = "consents.signOnTablet";

/**
 * Guarda la firma tomada en la tablet con un pase válido (ya verificado: puesto, firma y vencimiento).
 * Un pase sirve UNA vez: su identificador es la clave de idempotencia, así que un doble toque devuelve
 * el resultado del primero. La firma queda a nombre de quien inició el pase en la ficha.
 */
export async function signWithPass(
  db: Database,
  pass: SigningPass,
  input: {
    imagePng: Buffer;
    signerDocument?: { documentType: DocumentType; documentNumber: string } | null;
    ip: string;
    userAgent: string;
    now?: Date;
  },
): Promise<{ signatureId: string; replayed: boolean }> {
  return runAs(pass.startedBy, () =>
    withTransaction(
      async (tx) => {
        const outcome = await runOnce(
          tx,
          { key: pass.jti, action: TABLET_SIGN_ACTION, actor: pass.startedBy },
          async () => {
            const { id } = await recordSignature(tx, {
              customerId: pass.customerId,
              versionId: pass.versionId,
              participantIds: pass.participantIds,
              signerDocument: input.signerDocument ?? null,
              channel: "checkin_tablet",
              imagePng: input.imagePng,
              ip: input.ip,
              userAgent: input.userAgent,
              now: input.now,
            });
            return { signatureId: id };
          },
        );
        if ("conflict" in outcome) throw new Error("El pase de firma ya se usó.");
        return {
          signatureId: (outcome.value as { signatureId: string }).signatureId,
          replayed: outcome.replayed,
        };
      },
      { db },
    ),
  );
}
