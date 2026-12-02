import { eq } from "drizzle-orm";
import { z } from "zod";
import type { DbExecutor } from "../db/client";
import { jobs, notificationsLog } from "../db/schema";
import { nowUtc } from "../dates";
import type { EmailAttachment, EmailProvider } from "../providers/email";
import type { StorageProvider } from "../providers/storage";
import { registerJobHandler } from "../jobs/registry";
import { getSetting } from "../settings/service";
import { isEmailTemplate, renderEmail, type EmailBrand } from "./templates";

export interface EmailRuntimeConfig {
  appEnv: "local" | "test" | "production";
  /** En `test`, todo email se desvía acá. */
  testRedirect?: string;
}

export interface EmailHandlerDeps {
  provider: () => EmailProvider;
  config: () => EmailRuntimeConfig;
  brand: () => Promise<EmailBrand>;
  log?: (message: string) => void;
  /** Para leer los adjuntos del espacio privado. Sin él, un email con adjuntos falla. */
  storage?: () => Pick<StorageProvider, "getPrivate">;
}

const payloadSchema = z.object({
  notificationId: z.string(),
  template: z.string(),
  to: z.string(),
  data: z.unknown(),
  attachments: z
    .array(
      z.object({
        filename: z.string().min(1).max(120),
        storageKey: z.string().min(1).max(300),
        contentType: z.string().min(1).max(100),
      }),
    )
    .max(5)
    .optional(),
});

/** Borra del trabajo los datos del email (pueden incluir códigos) una vez terminado. */
async function redactPayload(db: DbExecutor, jobId: string, notificationId: string) {
  await db
    .update(jobs)
    .set({ payload: { notificationId, redacted: true } })
    .where(eq(jobs.id, jobId));
}

/**
 * Tarea `email.send`: arma el email, lo envía y actualiza la fila de `notifications_log`.
 * Se puede correr dos veces sin daño: si la fila ya figura como enviada, no vuelve a enviar.
 */
export function registerEmailJobHandler(deps: EmailHandlerDeps): void {
  const log = deps.log ?? console.log;

  registerJobHandler("email.send", payloadSchema, async (payload, { db, jobId }) => {
    const [row] = await db
      .select()
      .from(notificationsLog)
      .where(eq(notificationsLog.id, payload.notificationId))
      .limit(1);
    if (!row || row.status === "sent" || row.status === "skipped") {
      await redactPayload(db, jobId, payload.notificationId);
      return;
    }

    const finish = async (values: Partial<typeof notificationsLog.$inferInsert>) => {
      await db
        .update(notificationsLog)
        .set({ ...values, updatedAt: nowUtc() })
        .where(eq(notificationsLog.id, row.id));
    };

    if (!isEmailTemplate(payload.template)) {
      await finish({ status: "failed", error: `Plantilla desconocida: ${payload.template}` });
      await redactPayload(db, jobId, row.id);
      return;
    }

    const brand = await deps.brand();
    const rendered = renderEmail(payload.template, payload.data, brand);
    const provider = deps.provider();
    const config = deps.config();

    // Ambiente de test: todo email se desvía; sin destinatario de desvío configurado, no sale ninguno.
    let recipient = payload.to;
    let originalRecipient: string | null = null;
    if (config.appEnv === "test") {
      if (!config.testRedirect) {
        await finish({
          status: "skipped",
          subject: rendered.subject,
          error: "Ambiente de test sin TEST_EMAIL_REDIRECT: el email no se envía.",
        });
        await redactPayload(db, jobId, row.id);
        return;
      }
      originalRecipient = payload.to;
      recipient = config.testRedirect;
    }

    // Sin proveedor: no se envía. Fuera de producción, el contenido se muestra en el registro del servidor.
    if (!provider.enabled) {
      if (config.appEnv !== "production") {
        log(`[email omitido] Para: ${payload.to}\nAsunto: ${rendered.subject}\n${rendered.text}`);
      }
      await finish({
        status: "skipped",
        recipient,
        originalRecipient,
        subject: rendered.subject,
        error: "Sin proveedor de email (EMAIL_PROVIDER=none).",
      });
      await redactPayload(db, jobId, row.id);
      return;
    }

    try {
      let attachments: EmailAttachment[] | undefined;
      if (payload.attachments?.length) {
        const storage = deps.storage?.();
        if (!storage) throw new Error("No hay almacenamiento para leer los adjuntos del email.");
        attachments = [];
        for (const file of payload.attachments)
          attachments.push({
            filename: file.filename,
            contentType: file.contentType,
            content: await storage.getPrivate(file.storageKey),
          });
      }
      const { messageId } = await provider.send({ to: recipient, ...rendered, attachments });
      await finish({
        status: "sent",
        recipient,
        originalRecipient,
        subject: rendered.subject,
        providerMessageId: messageId,
        error: null,
        sentAt: nowUtc(),
      });
      await redactPayload(db, jobId, row.id);
    } catch (error) {
      await finish({
        status: "failed",
        recipient,
        originalRecipient,
        subject: rendered.subject,
        error: (error instanceof Error ? error.message : String(error)).slice(0, 1000),
      });
      // Se relanza: el trabajo se reintenta con espera creciente.
      throw error;
    }
  });
}

/** Marca del negocio para el marco de los emails, leída de la configuración. */
export async function brandFromSettings(): Promise<EmailBrand> {
  const identity = await getSetting("business.identity");
  return { name: identity.name, logoUrl: null };
}
