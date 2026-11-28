import type { EmailProvider, OutgoingEmail, SendResult } from "./index";

/** Doble de prueba: guarda los envíos en memoria, sin red, y permite simular fallos. */
export class FakeEmailProvider implements EmailProvider {
  readonly enabled = true;
  readonly sent: OutgoingEmail[] = [];
  private failures: Error[] = [];
  private counter = 0;

  /** El próximo envío falla con este error. */
  failNext(error: Error = new Error("fallo simulado del proveedor")): void {
    this.failures.push(error);
  }

  async send(email: OutgoingEmail): Promise<SendResult> {
    const failure = this.failures.shift();
    if (failure) throw failure;
    this.sent.push(email);
    this.counter += 1;
    return { messageId: `fake-${this.counter}` };
  }

  reset(): void {
    this.sent.length = 0;
    this.failures = [];
    this.counter = 0;
  }
}
