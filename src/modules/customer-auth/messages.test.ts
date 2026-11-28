import { describe, expect, it } from "vitest";
import { authErrorMessage } from "./messages";

describe("mensajes de error de ingreso", () => {
  it("traduce los códigos conocidos", () => {
    expect(authErrorMessage({ code: "INVALID_EMAIL_OR_PASSWORD" })).toContain("no son correctos");
    expect(authErrorMessage({ code: "OTP_EXPIRED" })).toContain("venció");
  });

  it("para lo desconocido muestra un mensaje genérico, sin detalles técnicos", () => {
    const message = authErrorMessage({ code: "ALGO_RARO_INTERNO", status: 500 });
    expect(message).not.toContain("ALGO_RARO_INTERNO");
    expect(authErrorMessage(null)).toBe(message);
  });

  it("avisa cuando se superó el límite de pedidos", () => {
    expect(authErrorMessage({ status: 429 })).toContain("demasiados intentos");
  });
});
