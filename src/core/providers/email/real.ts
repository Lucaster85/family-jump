import type { EmailProvider, OutgoingEmail, SendResult } from "./index";

export interface ResendOptions {
  apiKey: string;
  from: string;
  /** Para las pruebas. */
  fetchImpl?: typeof fetch;
  baseUrl?: string;
}

/** Proveedor real sobre la API de Resend. Se activa con `EMAIL_PROVIDER=resend`. */
export class ResendEmailProvider implements EmailProvider {
  readonly enabled = true;

  constructor(private readonly options: ResendOptions) {}

  async send(email: OutgoingEmail): Promise<SendResult> {
    const { apiKey, from, fetchImpl = fetch, baseUrl = "https://api.resend.com" } = this.options;
    const response = await fetchImpl(`${baseUrl}/emails`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [email.to],
        subject: email.subject,
        html: email.html,
        text: email.text,
        ...(email.attachments?.length
          ? {
              attachments: email.attachments.map((file) => ({
                filename: file.filename,
                content: file.content.toString("base64"),
              })),
            }
          : {}),
      }),
    });
    if (!response.ok) {
      // No se vuelca el cuerpo completo: puede traer datos del mensaje.
      throw new Error(`Resend respondió ${response.status}`);
    }
    const body = (await response.json()) as { id?: string };
    if (!body.id) throw new Error("Resend no devolvió un identificador de mensaje");
    return { messageId: body.id };
  }
}
