import type { DbExecutor } from "../db/client";
import { notificationsLog } from "../db/schema";
import { nowUtc } from "../dates";
import { newId } from "../ids";
import { enqueue } from "../jobs/enqueue";
import { EMAIL_TEMPLATES, type EmailTemplateData, type EmailTemplateName } from "./templates";

export interface RelatedEntity {
  type: string;
  id: string;
}

/** Datos del trabajo `email.send`. Se borran del trabajo apenas el envío termina. */
export interface EmailJobPayload {
  notificationId: string;
  template: string;
  to: string;
  data: unknown;
  /** Adjuntos: se guardan en el espacio PRIVADO y se leen recién al enviar (la cola no lleva archivos). */
  attachments?: StoredAttachment[];
}

export interface StoredAttachment {
  filename: string;
  storageKey: string;
  contentType: string;
}

/**
 * Pide el envío de un email: crea la fila en `notifications_log` y encola la tarea `email.send`.
 * Acepta una transacción para que la fila y la tarea queden junto con el cambio que las origina.
 * **No da por hecho que el email llega**: lo que depende de un email consulta `isEmailEnabled()`.
 */
export async function sendEmail<T extends EmailTemplateName>(
  executor: DbExecutor,
  template: T,
  to: string,
  data: EmailTemplateData<T>,
  related?: RelatedEntity,
  options: { attachments?: StoredAttachment[] } = {},
): Promise<{ notificationId: string }> {
  // Se valida antes de encolar: un dato inválido falla en quien lo pide, no en el worker.
  EMAIL_TEMPLATES[template].schema.parse(data);

  const notificationId = newId();
  const now = nowUtc();
  await executor.insert(notificationsLog).values({
    id: notificationId,
    channel: "email",
    template,
    recipient: to,
    relatedType: related?.type ?? null,
    relatedId: related?.id ?? null,
    status: "queued",
    createdAt: now,
    updatedAt: now,
  });
  const payload: EmailJobPayload = {
    notificationId,
    template,
    to,
    data,
    ...(options.attachments?.length ? { attachments: options.attachments } : {}),
  };
  await enqueue(executor, "email.send", payload);
  return { notificationId };
}
