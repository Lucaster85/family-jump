import { describe, expect, it } from "vitest";
import { formatCountdown } from "../../bookings/countdown";
import { parseEnv } from "../../env";
import { createPaymentProvider, FakePaymentProvider, NonePaymentProvider } from "./index";

// Pago de la reserva web (plan de la etapa 4, sección 4.6).
describe("proveedor de pago", () => {
  it("`none` no ofrece pago; `fake` arma el checkout simulado y responde lo que se decide", async () => {
    expect(createPaymentProvider({ PAYMENT_PROVIDER: "none", APP_URL: "http://x" })).toBeInstanceOf(
      NonePaymentProvider,
    );
    expect(new NonePaymentProvider().enabled).toBe(false);
    const fake = createPaymentProvider({ PAYMENT_PROVIDER: "fake", APP_URL: "http://local:3000/" });
    expect(fake).toBeInstanceOf(FakePaymentProvider);
    FakePaymentProvider.reset();
    const checkout = await fake.createCheckout({
      reference: "REF1",
      amount: "20000.00",
      description: "Reserva",
      expiresAt: new Date(),
      returnUrl: "http://local:3000/reservar/listo/X",
    });
    expect(checkout).toEqual({
      checkoutUrl: "http://local:3000/reservar/pago-simulado/REF1",
      providerPaymentId: "fake-REF1",
    });
    expect(await fake.getPayment("REF1")).toMatchObject({ status: "pending", amount: "20000.00" });
    (fake as FakePaymentProvider).decide("REF1", "approved", "20000.00", new Date("2027-01-01"));
    expect(await fake.getPayment("REF1")).toEqual({
      status: "approved",
      providerPaymentId: "fake-REF1",
      amount: "20000.00",
      approvedAt: new Date("2027-01-01"),
    });
    expect((await fake.getPayment("OTRA")).status).toBe("pending");
  });
});

describe("PAYMENT_PROVIDER", () => {
  const base = {
    APP_URL: "https://ejemplo.com",
    DATABASE_URL: "mysql://x",
    MIGRATION_DATABASE_URL: "mysql://x",
    BETTER_AUTH_SECRET: "x".repeat(32),
    STAFF_SESSION_SECRET: "y".repeat(32),
  };
  it("por defecto `none`; `fake` solo con APP_ENV local o test (con production la app no arranca)", () => {
    expect(parseEnv({ ...base, APP_ENV: "production" }).PAYMENT_PROVIDER).toBe("none");
    expect(parseEnv({ ...base, APP_ENV: "local", PAYMENT_PROVIDER: "fake" }).PAYMENT_PROVIDER).toBe(
      "fake",
    );
    expect(parseEnv({ ...base, APP_ENV: "test", PAYMENT_PROVIDER: "fake" }).PAYMENT_PROVIDER).toBe(
      "fake",
    );
    expect(() => parseEnv({ ...base, APP_ENV: "production", PAYMENT_PROVIDER: "fake" })).toThrow(
      /PAYMENT_PROVIDER/,
    );
  });
});

describe("cuenta regresiva", () => {
  it("«14:32» para pagar; nunca negativa", () => {
    const now = new Date("2027-01-01T12:00:00Z");
    expect(formatCountdown(new Date("2027-01-01T12:14:32Z"), now)).toBe("14:32");
    expect(formatCountdown("2027-01-01T12:00:05.000Z", now)).toBe("0:05");
    expect(formatCountdown(new Date("2027-01-01T11:59:00Z"), now)).toBe("0:00");
  });
});
