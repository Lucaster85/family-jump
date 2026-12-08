import { describe, expect, it } from "vitest";
import { renderEmail } from "../email/templates";
import { noticeDay, whatsappNumber } from "./notices";

// Los avisos de una reserva (plan de la etapa 4, paso RS11).
const data = {
  name: "Ana",
  code: "KX3PM7QA",
  dayText: "sábado 12 de diciembre",
  time: "15:00",
  products: ["1 hora ×2"],
  arrivalMinutes: 15,
  pendingConsents: ["Lucía Prueba"],
  consentUrl: "https://ejemplo.com/cuenta/consentimiento",
  bookingUrl: "https://ejemplo.com/cuenta/reservas/KX3PM7QA",
};
const brand = { name: "Parque de prueba" };

describe("plantillas de reserva", () => {
  it.each(["booking-confirmed", "booking-reminder", "booking-reprogrammed"] as const)(
    "%s lleva código, cuándo, productos, llegada, consentimientos pendientes y su enlace",
    (template) => {
      const email = renderEmail(template, data, brand);
      expect(email.subject).toContain("KX3PM7QA — Parque de prueba");
      for (const part of [
        "sábado 12 de diciembre a las 15:00",
        "1 hora ×2",
        "Llegá 15 minutos antes.",
        "Lucía Prueba",
        "/cuenta/consentimiento",
        "/cuenta/reservas/KX3PM7QA",
      ]) {
        expect(email.text).toContain(part);
        expect(email.html).toContain(part);
      }
    },
  );

  it("la cancelación no pide llegar antes ni firmar", () => {
    const email = renderEmail("booking-cancelled", data, brand);
    expect(email.text).toContain("cancelada");
    expect(email.text).not.toContain("Llegá");
    expect(email.text).not.toContain("Lucía");
  });

  it("escapa lo que escribió una persona", () => {
    const email = renderEmail("booking-confirmed", { ...data, name: "<img>" }, brand);
    expect(email.html).not.toContain("<img>");
  });
});

describe("el número para WhatsApp", () => {
  it("un celular argentino va con 549; uno de otro país, como está", () => {
    expect(whatsappNumber("11 5555-7788")).toBe("5491155557788");
    expect(whatsappNumber("+54 9 11 5555 7788")).toBe("5491155557788");
    expect(whatsappNumber("+598 99 123 456")).toBe("59899123456");
  });
});

it("el día se escribe en la zona de la sede", () => {
  expect(noticeDay(new Date("2026-12-13T01:00:00Z"), "America/Argentina/Buenos_Aires")).toBe(
    "sábado 12 de diciembre",
  );
});
