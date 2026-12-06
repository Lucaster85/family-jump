/**
 * La implementación real del pago online (Mercado Pago) llega en la etapa 5, sobre el contrato de
 * `index.ts` y el mismo punto de entrada (`handlePaymentUpdate`). Hasta entonces, en producción el
 * proveedor es `none` y la reserva online no se ofrece.
 */
export { NonePaymentProvider as RealPaymentProvider } from "./none";
