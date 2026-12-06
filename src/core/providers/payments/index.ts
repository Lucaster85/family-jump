import { FakePaymentProvider } from "./fake";
import { NonePaymentProvider } from "./none";

/**
 * Contrato del pago online (plan de la etapa 4, sección 4.6). La etapa 4 trae `none` (la reserva online
 * no se ofrece) y `fake` (pago simulado, solo con `APP_ENV` local o test); la etapa 5 suma Mercado Pago
 * en `real.ts` sobre este mismo contrato. Nunca se llama adentro de una transacción.
 */
export type ProviderPaymentStatus = "pending" | "approved" | "rejected" | "cancelled";

export interface ProviderPayment {
  status: ProviderPaymentStatus;
  providerPaymentId: string | null;
  amount: string | null;
  approvedAt: Date | null;
}

export interface PaymentProvider {
  /** `none`, `fake` (y en la etapa 5, `mercadopago`). */
  readonly name: string;
  /** `false`: no hay pago online y la reserva web no se ofrece. */
  readonly enabled: boolean;
  createCheckout(params: {
    reference: string;
    amount: string;
    description: string;
    expiresAt: Date;
    returnUrl: string;
  }): Promise<{ checkoutUrl: string; providerPaymentId?: string | null }>;
  /** Lo que dice el proveedor del pago con esa referencia (no se cree lo que llega de afuera). */
  getPayment(reference: string): Promise<ProviderPayment>;
}

/** Elige el proveedor según `PAYMENT_PROVIDER` (la validación de `env.ts` impide `fake` en producción). */
export function createPaymentProvider(env: {
  PAYMENT_PROVIDER: "none" | "fake";
  APP_URL: string;
}): PaymentProvider {
  return env.PAYMENT_PROVIDER === "fake"
    ? new FakePaymentProvider(env.APP_URL)
    : new NonePaymentProvider();
}

export { FakePaymentProvider, NonePaymentProvider };
