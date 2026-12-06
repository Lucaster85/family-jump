import type { PaymentProvider, ProviderPayment } from "./index";

/** Sin pago online: la reserva web no se ofrece. */
export class NonePaymentProvider implements PaymentProvider {
  readonly name = "none";
  readonly enabled = false;
  async createCheckout(): Promise<{ checkoutUrl: string }> {
    throw new Error("No hay pago online configurado.");
  }
  async getPayment(): Promise<ProviderPayment> {
    return { status: "pending", providerPaymentId: null, amount: null, approvedAt: null };
  }
}
