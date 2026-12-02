import { describe, expect, it } from "vitest";
import {
  DEFAULT_TIME_ZONE,
  DateError,
  businessDate,
  fromLocalInput,
  localTime,
  toLocalInput,
  toZonedParts,
} from "./dates";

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

describe("fecha y hora local del negocio", () => {
  it("pasa la hora local de Buenos Aires (UTC-3, sin horario de verano) a UTC y vuelve", () => {
    const utc = fromLocalInput("2026-12-24T09:30", "America/Argentina/Buenos_Aires");
    expect(utc.toISOString()).toBe("2026-12-24T12:30:00.000Z");
    expect(toLocalInput(utc, "America/Argentina/Buenos_Aires")).toBe("2026-12-24T09:30");
  });

  it("respeta el cambio de hora de otras zonas", () => {
    // Madrid: verano UTC+2, invierno UTC+1.
    expect(fromLocalInput("2026-07-01T12:00", "Europe/Madrid").toISOString()).toBe(
      "2026-07-01T10:00:00.000Z",
    );
    expect(fromLocalInput("2026-01-01T12:00", "Europe/Madrid").toISOString()).toBe(
      "2026-01-01T11:00:00.000Z",
    );
    expect(toLocalInput(fromLocalInput("2026-03-29T04:00", "Europe/Madrid"), "Europe/Madrid")).toBe(
      "2026-03-29T04:00",
    );
  });

  it("rechaza lo que no es una fecha y hora válida", () => {
    for (const bad of [
      "",
      "2026-12-24",
      "2026-12-24 09:30",
      "2026-13-01T10:00",
      "2026-02-30T10:00",
      "2026-12-24T25:00",
      "2026-12-24T10:61",
    ])
      expect(() => fromLocalInput(bad, "America/Argentina/Buenos_Aires"), bad).toThrow();
  });
});

describe("edad a una fecha", () => {
  it("cuenta los años cumplidos: el día del cumpleaños suma uno", async () => {
    const { ageOn } = await import("./dates");
    expect(ageOn("2019-12-02", "2026-12-01")).toBe(6);
    expect(ageOn("2019-12-02", "2026-12-02")).toBe(7);
    expect(ageOn("2019-12-02", "2027-01-15")).toBe(7);
    expect(ageOn("2026-03-10", "2026-12-01")).toBe(0);
  });

  it("un nacido el 29 de febrero cumple el 1 de marzo en un año común", async () => {
    const { ageOn } = await import("./dates");
    expect(ageOn("2020-02-29", "2027-02-28")).toBe(6);
    expect(ageOn("2020-02-29", "2027-03-01")).toBe(7);
  });

  it("una fecha futura da cero y una fecha mal escrita falla", async () => {
    const { ageOn } = await import("./dates");
    expect(ageOn("2030-01-01", "2026-12-01")).toBe(0);
    expect(() => ageOn("01/12/2019", "2026-12-01")).toThrow(DateError);
  });

  it("reconoce fechas que no existen", async () => {
    const { isValidDateOnly } = await import("./dates");
    expect(isValidDateOnly("2024-02-29")).toBe(true);
    expect(isValidDateOnly("2026-02-29")).toBe(false);
    expect(isValidDateOnly("2026-04-31")).toBe(false);
    expect(isValidDateOnly("2026-4-1")).toBe(false);
  });
});
