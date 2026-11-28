import { describe, expect, it } from "vitest";
import { DEFAULT_TIME_ZONE, DateError, businessDate, localTime, toZonedParts } from "./dates";

const BUENOS_AIRES = DEFAULT_TIME_ZONE;

describe("dates", () => {
  it("una venta de las 22:00 de Buenos Aires cae en la fecha de negocio de Buenos Aires", () => {
    // 22:00 en Buenos Aires (UTC-3) del 15/03/2026 son las 01:00 UTC del 16/03/2026.
    const instant = new Date("2026-03-16T01:00:00.000Z");
    expect(businessDate(instant, BUENOS_AIRES)).toBe("2026-03-15");
    expect(localTime(instant, BUENOS_AIRES)).toBe("22:00");
    expect(businessDate(instant, "UTC")).toBe("2026-03-16");
  });

  it("a las 00:30 de Buenos Aires ya es el día siguiente", () => {
    const instant = new Date("2026-03-16T03:30:00.000Z");
    expect(businessDate(instant, BUENOS_AIRES)).toBe("2026-03-16");
    expect(localTime(instant, BUENOS_AIRES)).toBe("00:30");
  });

  it("convierte a la zona de una sede en todos sus campos", () => {
    const instant = new Date("2026-12-31T23:59:59.000Z");
    expect(toZonedParts(instant, BUENOS_AIRES)).toEqual({
      year: 2026,
      month: 12,
      day: 31,
      hour: 20,
      minute: 59,
      second: 59,
    });
    // Zona con cambio de año: Tokio (UTC+9).
    expect(businessDate(instant, "Asia/Tokyo")).toBe("2027-01-01");
  });

  it("rellena con ceros el mes y el día", () => {
    expect(businessDate(new Date("2026-01-05T12:00:00.000Z"), BUENOS_AIRES)).toBe("2026-01-05");
  });

  it("rechaza zonas horarias y fechas inválidas", () => {
    expect(() => businessDate(new Date(), "No/Existe")).toThrow(DateError);
    expect(() => businessDate(new Date("fecha rota"), BUENOS_AIRES)).toThrow(DateError);
  });
});
