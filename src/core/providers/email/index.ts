import { FakeEmailProvider } from "./fake";
import { NoopEmailProvider } from "./none";
import { ResendEmailProvider } from "./real";

export interface EmailAttachment {
  filename: string;
  content: Buffer;
  contentType: string;
}

export interface OutgoingEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Archivos adjuntos (por ejemplo, el PDF de un consentimiento). */
  attachments?: EmailAttachment[];
}

export interface SendResult {
  /** Identificador que devuelve el proveedor, para rastrear el envío. */
  messageId: string;
}

/** Contrato de todo proveedor de email. Ninguna función da por hecho que el email llega. */
export interface EmailProvider {
  /** `false` para el proveedor que no envía (`none`). */
  readonly enabled: boolean;
  send(email: OutgoingEmail): Promise<SendResult>;
}

/** Elige el proveedor según `EMAIL_PROVIDER`: `none` (por defecto) o `resend`. */
export function createEmailProvider(env: {
  EMAIL_PROVIDER: "none" | "resend";
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
}): EmailProvider {
  if (env.EMAIL_PROVIDER === "resend") {
    if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
      throw new Error("EMAIL_PROVIDER=resend necesita RESEND_API_KEY y EMAIL_FROM.");
    }
    return new ResendEmailProvider({ apiKey: env.RESEND_API_KEY, from: env.EMAIL_FROM });
  }
  return new NoopEmailProvider();
}

export { FakeEmailProvider, NoopEmailProvider, ResendEmailProvider };
