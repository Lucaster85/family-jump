import { describe, expect, it } from "vitest";
import {
  HoursError,
  minutesOf,
  normalizeTime,
  resolveOpeningHours,
  validateException,
  validateRanges,
  weekdayOf,
} from "./rules";

// Fechas inventadas. 2037-10-12 es lunes.
const MONDAY_HOLIDAY = "2037-10-12";
const TUESDAY = "2037-10-13";
const regular = [{ opensAt: "10:00", closesAt: "20:00" }];

describe("fechas y horas", () => {
  it("calcula el día de la semana: 1 = lunes … 7 = domingo", () => {
    expect(weekdayOf("2037-10-12")).toBe(1);
    expect(weekdayOf("2037-10-13")).toBe(2);
    expect(weekdayOf("2037-10-18")).toBe(7);
  });

  it("rechaza fechas que no existen", () => {
    expect(() => weekdayOf("2037-02-30")).toThrow(HoursError);
    expect(() => weekdayOf("12/10/2037")).toThrow(HoursError);
  });

  it("normaliza horas con o sin segundos y rechaza las inválidas", () => {
    expect(normalizeTime("09:05:00")).toBe("09:05");
    expect(normalizeTime("23:59")).toBe("23:59");
    expect(() => normalizeTime("24:00")).toThrow(HoursError);
    expect(() => normalizeTime("9:5")).toThrow(HoursError);
    expect(minutesOf("01:30")).toBe(90);
  });
});

describe("tramos de un día", () => {
  it("el cierre tiene que ser posterior a la apertura", () => {
    expect(() => validateRanges([{ opensAt: "20:00", closesAt: "10:00" }])).toThrow(/posterior/);
    expect(() => validateRanges([{ opensAt: "10:00", closesAt: "10:00" }])).toThrow(/posterior/);
  });

  it("los tramos de un día no se pisan, y se devuelven ordenados", () => {
    expect(() =>
      validateRanges([
        { opensAt: "10:00", closesAt: "14:00" },
        { opensAt: "13:00", closesAt: "18:00" },
      ]),
    ).toThrow(/pisar/);
    const ordered = validateRanges([
      { opensAt: "16:00", closesAt: "20:00" },
      { opensAt: "10:00", closesAt: "14:00" },
    ]);
    expect(ordered.map((r) => r.opensAt)).toEqual(["10:00", "16:00"]);
    // Tramos pegados (uno termina cuando empieza el otro) están bien.
    expect(() =>
      validateRanges([
        { opensAt: "10:00", closesAt: "14:00" },
        { opensAt: "14:00", closesAt: "18:00" },
      ]),
    ).not.toThrow();
  });

  it("un horario especial necesita apertura y cierre; uno cerrado no", () => {
    expect(() =>
      validateException({ type: "special_hours", opensAt: null, closesAt: "20:00" }),
    ).toThrow(/necesita/);
    expect(() =>
      validateException({ type: "special_hours", opensAt: "20:00", closesAt: "14:00" }),
    ).toThrow(/posterior/);
    expect(validateException({ type: "closed", opensAt: null, closesAt: null })).toBeNull();
    expect(
      validateException({ type: "special_hours", opensAt: "14:00", closesAt: "20:00" }),
    ).toEqual({ opensAt: "14:00", closesAt: "20:00" });
  });
});

describe("horario de un día", () => {
  it("día habitual: vale el horario de ese día de la semana", () => {
    const hours = resolveOpeningHours({ date: TUESDAY, regularRanges: regular });
    expect(hours).toMatchObject({
      open: true,
      ranges: regular,
      isHoliday: false,
      source: "regular",
      exceptionType: null,
    });
  });

  it("día sin horario: está cerrado", () => {
    const hours = resolveOpeningHours({ date: MONDAY_HOLIDAY, regularRanges: [] });
    expect(hours).toMatchObject({ open: false, ranges: [], source: "regular" });
  });

  it("excepción cerrado: manda sobre el horario habitual", () => {
    const hours = resolveOpeningHours({
      date: TUESDAY,
      regularRanges: regular,
      exception: { type: "closed", opensAt: null, closesAt: null, description: "Mantenimiento" },
    });
    expect(hours).toMatchObject({
      open: false,
      ranges: [],
      source: "exception",
      exceptionType: "closed",
      description: "Mantenimiento",
    });
  });

  it("excepción de horario especial: abre con el horario cargado, aunque el día fuera cerrado", () => {
    const hours = resolveOpeningHours({
      date: MONDAY_HOLIDAY,
      regularRanges: [],
      exception: { type: "special_hours", opensAt: "14:00", closesAt: "20:00" },
    });
    expect(hours).toMatchObject({
      open: true,
      ranges: [{ opensAt: "14:00", closesAt: "20:00" }],
      exceptionType: "special_hours",
    });
  });

  it("un feriado SIN horario especial se comporta como cualquier día: el lunes cerrado sigue cerrado", () => {
    const hours = resolveOpeningHours({
      date: MONDAY_HOLIDAY,
      regularRanges: [],
      holiday: { name: "Feriado de ejemplo" },
    });
    expect(hours).toMatchObject({
      open: false,
      isHoliday: true,
      holidayName: "Feriado de ejemplo",
      source: "regular",
    });
  });

  it("un feriado SIN horario especial en un día que abre, abre con su horario habitual", () => {
    const hours = resolveOpeningHours({
      date: TUESDAY,
      regularRanges: regular,
      holiday: { name: "Feriado de ejemplo" },
    });
    expect(hours).toMatchObject({ open: true, ranges: regular, isHoliday: true });
  });

  it("EJEMPLO DEL PLAN: lunes sin horario + feriado + horario especial de 14 a 20 → abre de 14 a 20 y cuenta como feriado", () => {
    const hours = resolveOpeningHours({
      date: MONDAY_HOLIDAY,
      regularRanges: [],
      holiday: { name: "Feriado de ejemplo" },
      exception: { type: "special_hours", opensAt: "14:00", closesAt: "20:00" },
    });
    expect(hours).toMatchObject({
      open: true,
      isHoliday: true,
      ranges: [{ opensAt: "14:00", closesAt: "20:00" }],
    });
  });

  it("un feriado con excepción cerrada queda cerrado y sigue siendo feriado", () => {
    const hours = resolveOpeningHours({
      date: TUESDAY,
      regularRanges: regular,
      holiday: { name: "X" },
      exception: { type: "closed", opensAt: null, closesAt: null },
    });
    expect(hours).toMatchObject({ open: false, isHoliday: true });
  });
});
