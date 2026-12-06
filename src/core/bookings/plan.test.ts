import { describe, expect, it } from "vitest";
import { slotBlockInputSchema } from "./blocks";
import {
  blockedSeatsFor,
  jumpRangeText,
  planSlots,
  slotHours,
  type BlockData,
  type SlotTemplateData,
} from "./slots";

// Franjas de un día (plan de la etapa 4, sección 4.2) y bloqueos (A6).
const TZ = "America/Argentina/Buenos_Aires";
const zone = { id: "main", capacity: 60, turnoverMinutes: 10 };

function template(over: Partial<SlotTemplateData>): SlotTemplateData {
  return {
    id: "t",
    name: "Regla",
    weekdays: "1234567",
    timeFrom: null,
    timeTo: null,
    dateFrom: null,
    dateTo: null,
    holidayMode: "as_weekday",
    capacity: null,
    turnoverMinutes: null,
    position: 1,
    ...over,
  };
}

const templates = new Map([
  [
    "main",
    [
      template({
        id: "vac",
        dateFrom: "2027-07-13",
        dateTo: "2027-07-24",
        capacity: 100,
        position: 1,
      }),
      template({
        id: "sab",
        weekdays: "6",
        timeFrom: "15:00",
        timeTo: "19:00",
        capacity: 80,
        turnoverMinutes: 15,
        position: 2,
      }),
    ],
  ],
]);

const plan = (
  date: string,
  ranges: { opensAt: string; closesAt: string }[],
  holidays = new Set<string>(),
) => planSlots({ date, zones: [zone], templates, openingRanges: ranges, holidays, timeZone: TZ });

describe("planSlots: los cinco ejemplos de la sección 4.2", () => {
  it("sábado común 10 a 20: diez franjas; de 15 a 18 con 80 y recambio 15, el resto con 60", () => {
    const slots = plan("2027-03-06", [{ opensAt: "10:00", closesAt: "20:00" }]);
    expect(slots.map((s) => s.time)).toEqual([
      "10:00",
      "11:00",
      "12:00",
      "13:00",
      "14:00",
      "15:00",
      "16:00",
      "17:00",
      "18:00",
      "19:00",
    ]);
    expect(slots.map((s) => [s.capacity, s.turnoverMinutes])).toEqual([
      [60, 10],
      [60, 10],
      [60, 10],
      [60, 10],
      [60, 10],
      [80, 15],
      [80, 15],
      [80, 15],
      [80, 15],
      [60, 10],
    ]);
    // Inicio en UTC, fin una hora después y fecha de negocio.
    expect(slots[0].startsAt.toISOString()).toBe("2027-03-06T13:00:00.000Z");
    expect(slots[0].endsAt.toISOString()).toBe("2027-03-06T14:00:00.000Z");
    expect(slots[0].businessDate).toBe("2027-03-06");
  });

  it("sábado en vacaciones: diez franjas con 100 (la regla de arriba gana)", () => {
    const slots = plan("2027-07-17", [{ opensAt: "10:00", closesAt: "20:00" }]);
    expect(slots).toHaveLength(10);
    expect(new Set(slots.map((s) => s.capacity))).toEqual(new Set([100]));
  });

  it("lunes cerrado: ninguna", () => {
    expect(plan("2027-03-01", [])).toEqual([]);
  });

  it("lunes feriado con excepción 14:30 a 19:00: 15, 16, 17 y 18", () => {
    const slots = plan(
      "2027-03-01",
      [{ opensAt: "14:30", closesAt: "19:00" }],
      new Set(["2027-03-01"]),
    );
    expect(slots.map((s) => s.time)).toEqual(["15:00", "16:00", "17:00", "18:00"]);
  });

  it("viernes con dos tramos 10 a 13 y 16 a 21:30: 10, 11, 12, 16, 17, 18, 19 y 20", () => {
    const slots = plan("2027-03-05", [
      { opensAt: "16:00", closesAt: "21:30" },
      { opensAt: "10:00", closesAt: "13:00" },
    ]);
    expect(slots.map((s) => s.time)).toEqual([
      "10:00",
      "11:00",
      "12:00",
      "16:00",
      "17:00",
      "18:00",
      "19:00",
      "20:00",
    ]);
  });
});

describe("planSlots: reglas y feriados", () => {
  it("recambio por regla y textos del turno («15:00 a 15:45»)", () => {
    const slot = plan("2027-03-06", [{ opensAt: "15:00", closesAt: "16:00" }])[0];
    expect(slot.turnoverMinutes).toBe(15);
    expect(jumpRangeText(slot.time, slot.turnoverMinutes)).toBe("15:00 a 15:45");
    expect(jumpRangeText("10:00", 10)).toBe("10:00 a 10:50");
  });

  it("una regla «también feriados» vale un feriado aunque no sea su día; «nunca en feriados» no", () => {
    const special = new Map([
      [
        "main",
        [
          template({ id: "fer", weekdays: "6", holidayMode: "include", capacity: 90, position: 1 }),
          template({
            id: "sem",
            weekdays: "12345",
            holidayMode: "exclude",
            capacity: 40,
            position: 2,
          }),
        ],
      ],
    ]);
    const day = (holiday: boolean) =>
      planSlots({
        date: "2027-03-01",
        zones: [zone],
        templates: special,
        openingRanges: [{ opensAt: "10:00", closesAt: "11:00" }],
        holidays: holiday ? new Set(["2027-03-01"]) : new Set(),
        timeZone: TZ,
      })[0].capacity;
    expect(day(true)).toBe(90);
    expect(day(false)).toBe(40);
  });

  it("una zona archivada no genera franjas", () => {
    expect(
      planSlots({
        date: "2027-03-06",
        zones: [{ ...zone, archived: true }],
        templates,
        openingRanges: [{ opensAt: "10:00", closesAt: "20:00" }],
        holidays: new Set(),
        timeZone: TZ,
      }),
    ).toEqual([]);
  });

  it("slotHours: la primera hora en punto que no es anterior a la apertura y que termina antes del cierre", () => {
    expect(slotHours({ opensAt: "09:15", closesAt: "12:00" })).toEqual(["10:00", "11:00"]);
    expect(slotHours({ opensAt: "10:00", closesAt: "10:59" })).toEqual([]);
  });
});

describe("blockedSeatsFor", () => {
  const block = (over: Partial<BlockData>): BlockData => ({
    id: "b",
    zoneId: null,
    dateFrom: "2027-03-06",
    dateTo: "2027-03-06",
    timeFrom: null,
    timeTo: null,
    seats: 20,
    ...over,
  });
  const slot = (time: string, zoneId = "main") => ({
    zoneId,
    businessDate: "2027-03-06",
    time,
    capacity: 60,
  });

  it("20 lugares de 15 a 17: las de 15 y 16 tienen 20 bloqueados; la de 17, nada", () => {
    const blocks = [block({ timeFrom: "15:00", timeTo: "17:00" })];
    expect(blockedSeatsFor(slot("15:00"), blocks)).toBe(20);
    expect(blockedSeatsFor(slot("16:00"), blocks)).toBe(20);
    expect(blockedSeatsFor(slot("17:00"), blocks)).toBe(0);
  });

  it("un cierre bloquea toda la capacidad; varios bloqueos se suman con tope en la capacidad", () => {
    expect(blockedSeatsFor(slot("10:00"), [block({ seats: null }), block({ seats: 5 })])).toBe(60);
    expect(blockedSeatsFor(slot("10:00"), [block({ seats: 40 }), block({ seats: 30 })])).toBe(60);
    expect(blockedSeatsFor(slot("10:00"), [block({ seats: 10 }), block({ seats: 5 })])).toBe(15);
  });

  it("zona, fecha y bloqueos levantados", () => {
    expect(blockedSeatsFor(slot("10:00"), [block({ zoneId: "kids" })])).toBe(0);
    expect(blockedSeatsFor(slot("10:00", "kids"), [block({ zoneId: "kids" })])).toBe(20);
    expect(
      blockedSeatsFor(slot("10:00"), [block({ dateFrom: "2027-03-07", dateTo: "2027-03-08" })]),
    ).toBe(0);
    expect(blockedSeatsFor(slot("10:00"), [block({ archived: true })])).toBe(0);
  });
});

describe("validación de un bloqueo", () => {
  const base = {
    locationId: "01ARZ3NDEKTSV4RRFFQ69G5FAV",
    dateFrom: "2027-03-06",
    dateTo: "2027-03-06",
    reason: "Cumpleaños privado",
  };
  it("sin lugares es un cierre; con lugares, de 1 a 2.000", () => {
    expect(slotBlockInputSchema.parse(base)).toMatchObject({
      seats: null,
      zoneId: null,
      timeFrom: null,
    });
    expect(slotBlockInputSchema.parse({ ...base, seats: "20" }).seats).toBe(20);
    expect(slotBlockInputSchema.safeParse({ ...base, seats: 0 }).success).toBe(false);
  });
  it("hasta 31 días, fechas en orden, horas las dos o ninguna, y motivo", () => {
    expect(slotBlockInputSchema.safeParse({ ...base, dateTo: "2027-04-05" }).success).toBe(true);
    expect(slotBlockInputSchema.safeParse({ ...base, dateTo: "2027-04-06" }).success).toBe(false);
    expect(slotBlockInputSchema.safeParse({ ...base, dateTo: "2027-03-05" }).success).toBe(false);
    expect(slotBlockInputSchema.safeParse({ ...base, timeFrom: "15:00" }).success).toBe(false);
    expect(slotBlockInputSchema.safeParse({ ...base, reason: " " }).success).toBe(false);
  });
});
