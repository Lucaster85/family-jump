import type { EmailProvider, SendResult } from "./index";

/** Sin servicio de email contratado: no envía nada. Quien lo usa registra el envío como `skipped`. */
export class NoopEmailProvider implements EmailProvider {
  readonly enabled = false;

  async send(): Promise<SendResult> {
    throw new Error("No hay proveedor de email configurado (EMAIL_PROVIDER=none).");
  }
}
