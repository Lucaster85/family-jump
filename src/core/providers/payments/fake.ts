import type { PaymentProvider, ProviderPayment, ProviderPaymentStatus } from "./index";

interface FakeRecord {
  amount: string;
  status: ProviderPaymentStatus;
  approvedAt: Date | null;
}

// Compartido por todo el proceso (Next puede cargar el módulo más de una vez).
const store: Map<string, FakeRecord> = ((
  globalThis as { __fjFakePayments?: Map<string, FakeRecord> }
).__fjFakePayments ??= new Map());

/**
 * Pago simulado (solo `APP_ENV` local o test): el checkout es la página `/reservar/pago-simulado/<ref>`,
 * donde "Aprobar" o "Rechazar" deciden el resultado. Las pruebas lo controlan con `decide`.
 */
export class FakePaymentProvider implements PaymentProvider {
  readonly name = "fake";
  readonly enabled = true;
  constructor(private readonly appUrl: string = "http://localhost:3000") {}

  async createCheckout(params: { reference: string; amount: string }) {
    store.set(params.reference, { amount: params.amount, status: "pending", approvedAt: null });
    return {
      checkoutUrl: `${this.appUrl.replace(/\/$/, "")}/reservar/pago-simulado/${params.reference}`,
      providerPaymentId: `fake-${params.reference}`,
    };
  }

  async getPayment(reference: string): Promise<ProviderPayment> {
    const record = store.get(reference);
    if (!record)
      return { status: "pending", providerPaymentId: null, amount: null, approvedAt: null };
    return {
      status: record.status,
      providerPaymentId: `fake-${reference}`,
      amount: record.amount,
      approvedAt: record.approvedAt,
    };
  }

  /** Lo que decide la persona (o la prueba) en el checkout simulado. */
  decide(reference: string, status: ProviderPaymentStatus, amount: string, at: Date = new Date()) {
    store.set(reference, {
      amount: store.get(reference)?.amount ?? amount,
      status,
      approvedAt: status === "approved" ? at : null,
    });
  }

  /** Solo para las pruebas. */
  static reset() {
    store.clear();
  }
}
