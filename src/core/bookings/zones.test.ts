import { describe, expect, it } from "vitest";
import { describeAges, jumpConfigInputSchema } from "./jump";
import {
  archiveZoneBlocker,
  BookingError,
  checkZoneName,
  describeFallback,
  describeZone,
  slotTemplateInputSchema,
  zoneInputSchema,
} from "./zones";

// Validaciones de zonas, reglas de aforo y saltos (plan de la etapa 4, paso RS1).
const LOCATION = "01ARZ3NDEKTSV4RRFFQ69G5FAV";

describe("zona", () => {
  it("acepta capacidad de 1 a 2.000 y recambio de 5 a 30 de a 5", () => {
    expect(
      zoneInputSchema.safeParse({ locationId: LOCATION, name: "Área principal", capacity: "60" })
        .success,
    ).toBe(true);
    for (const capacity of [0, 2001, 1.5])
      expect(zoneInputSchema.safeParse({ locationId: LOCATION, name: "A", capacity }).success).toBe(
        false,
      );
    for (const turnoverMinutes of [0, 7, 35])
      expect(
        zoneInputSchema.safeParse({
          locationId: LOCATION,
          name: "A",
          capacity: 10,
          turnoverMinutes,
        }).success,
      ).toBe(false);
    const parsed = zoneInputSchema.parse({ locationId: LOCATION, name: " Kids ", capacity: 20 });
    expect(parsed).toMatchObject({ name: "Kids", turnoverMinutes: 10, color: "blue" });
  });

  it("nombre único sin distinguir mayúsculas ni acentos", () => {
    const others = [{ id: "a", name: "Área principal" }];
    expect(() => checkZoneName("area PRINCIPAL", others)).toThrow(BookingError);
    expect(() => checkZoneName("Área principal", others, "a")).not.toThrow();
    expect(() => checkZoneName("Kids Zone", others)).not.toThrow();
  });

  it("textos de la zona", () => {
    expect(describeZone({ capacity: 60, turnoverMinutes: 10 })).toBe(
      "60 lugares · recambio 10 min",
    );
    expect(describeFallback({ capacity: 60, turnoverMinutes: 10 })).toBe(
      "Se usa la primera que coincide; si ninguna coincide, 60 lugares y 10 minutos de recambio.",
    );
  });

  it("no se archiva si la usan saltos o tiene franjas futuras con reservas", () => {
    expect(archiveZoneBlocker({ jumps: 2, bookedFutureSlots: 0 })).toBe(
      "La usan 2 saltos: pasalos a otra zona antes.",
    );
    expect(archiveZoneBlocker({ jumps: 1, bookedFutureSlots: 0 })).toContain("usa 1 salto");
    expect(archiveZoneBlocker({ jumps: 0, bookedFutureSlots: 3 })).toContain("reservas");
    expect(archiveZoneBlocker({ jumps: 0, bookedFutureSlots: 0 })).toBeNull();
  });
});

describe("regla de aforo", () => {
  const base = { name: "Sábados", weekdays: "6", holidayMode: "as_weekday" };
  it("pide capacidad, recambio o los dos", () => {
    const empty = slotTemplateInputSchema.safeParse(base);
    expect(empty.success).toBe(false);
    expect(slotTemplateInputSchema.safeParse({ ...base, capacity: 80 }).success).toBe(true);
    expect(slotTemplateInputSchema.safeParse({ ...base, turnoverMinutes: 15 }).success).toBe(true);
  });

  it("valida la ventana como las reglas de precio (sin días, solo con «solo feriados»)", () => {
    expect(slotTemplateInputSchema.safeParse({ ...base, weekdays: "", capacity: 80 }).success).toBe(
      false,
    );
    expect(
      slotTemplateInputSchema.safeParse({
        ...base,
        weekdays: "",
        holidayMode: "include",
        capacity: 80,
      }).success,
    ).toBe(true);
    expect(
      slotTemplateInputSchema.safeParse({
        ...base,
        capacity: 80,
        timeFrom: "19:00",
        timeTo: "15:00",
      }).success,
    ).toBe(false);
  });
});

describe("salto", () => {
  const zoneId = LOCATION;
  it("horas de 1 a 4, personas de 1 a 20, llegada de 0 a 60", () => {
    expect(
      jumpConfigInputSchema.safeParse({ zoneId, slotCount: "2", arrivalMinutes: "15" }).success,
    ).toBe(true);
    expect(
      jumpConfigInputSchema.safeParse({ zoneId, slotCount: 5, arrivalMinutes: 15 }).success,
    ).toBe(false);
    expect(
      jumpConfigInputSchema.safeParse({ zoneId, personsPerUnit: 21, arrivalMinutes: 15 }).success,
    ).toBe(false);
    expect(jumpConfigInputSchema.safeParse({ zoneId, arrivalMinutes: 61 }).success).toBe(false);
  });

  it("las edades son opcionales y desde ≤ hasta", () => {
    const parsed = jumpConfigInputSchema.parse({
      zoneId,
      arrivalMinutes: 15,
      minAge: "",
      maxAge: "",
    });
    expect(parsed).toMatchObject({ minAge: null, maxAge: null, requiresConsent: true });
    expect(
      jumpConfigInputSchema.safeParse({ zoneId, arrivalMinutes: 15, minAge: 6, maxAge: 2 }).success,
    ).toBe(false);
    expect(describeAges({ minAge: 2, maxAge: 6 })).toBe("De 2 a 6 años");
    expect(describeAges({ minAge: null, maxAge: null })).toBeNull();
  });
});
