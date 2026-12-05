import { describe, expect, it } from "vitest";
import {
  describeDates,
  describeTime,
  describeWeekdays,
  describeWindow,
  matchesWindow,
  useWindowSchema,
  type UseWindow,
} from "./window";

const base: UseWindow = {
  weekdays: "12345",
  timeFrom: "10:00",
  timeTo: "15:00",
  dateFrom: null,
  dateTo: null,
  holidayMode: "as_weekday",
};

describe("matchesWindow", () => {
  it("día, hora [desde, hasta) y feriado", () => {
    expect(matchesWindow(base, { date: "2026-12-09", time: "11:00", isHoliday: false })).toBe(true);
    expect(matchesWindow(base, { date: "2026-12-09", time: "15:00", isHoliday: false })).toBe(
      false,
    );
    expect(matchesWindow(base, { date: "2026-12-12", time: "11:00", isHoliday: false })).toBe(
      false,
    );
    expect(
      matchesWindow(
        { ...base, holidayMode: "exclude" },
        { date: "2026-12-07", time: "11:00", isHoliday: true },
      ),
    ).toBe(false);
    expect(
      matchesWindow(
        { ...base, weekdays: "", holidayMode: "include" },
        { date: "2026-12-07", time: "11:00", isHoliday: true },
      ),
    ).toBe(true);
  });
});

describe("validación de la ventana", () => {
  const ok = (over: Record<string, unknown>) =>
    useWindowSchema.safeParse({ weekdays: "12345", ...over }).success;

  it("días en orden y sin repetir; vacíos solo con «También todos los feriados»", () => {
    expect(ok({})).toBe(true);
    expect(ok({ weekdays: "21" })).toBe(false);
    expect(ok({ weekdays: "112" })).toBe(false);
    expect(ok({ weekdays: "18" })).toBe(false);
    expect(ok({ weekdays: "" })).toBe(false);
    expect(ok({ weekdays: "", holidayMode: "include" })).toBe(true);
  });

  it("horas: las dos o ninguna, y el fin después del inicio", () => {
    expect(ok({ timeFrom: "10:00", timeTo: "15:00" })).toBe(true);
    expect(ok({ timeFrom: "10:00", timeTo: "" })).toBe(false);
    expect(ok({ timeFrom: "15:00", timeTo: "10:00" })).toBe(false);
    expect(ok({ timeFrom: "25:00", timeTo: "26:00" })).toBe(false);
    expect(
      useWindowSchema.parse({ weekdays: "1", timeFrom: "10:00:00", timeTo: "11:30" }),
    ).toMatchObject({
      timeFrom: "10:00",
      timeTo: "11:30",
    });
  });

  it("fechas válidas y «desde» no posterior a «hasta»", () => {
    expect(ok({ dateFrom: "2026-12-01", dateTo: "2026-12-31" })).toBe(true);
    expect(ok({ dateFrom: "2026-12-31", dateTo: "2026-12-01" })).toBe(false);
    expect(ok({ dateFrom: "2026-02-30" })).toBe(false);
  });
});

describe("la ventana en palabras", () => {
  it("días", () => {
    expect(describeWeekdays("1234567")).toBe("Todos los días");
    expect(describeWeekdays("1234")).toBe("Lunes a jueves");
    expect(describeWeekdays("12345")).toBe("Lunes a viernes");
    expect(describeWeekdays("6")).toBe("Sábados");
    expect(describeWeekdays("67")).toBe("Sábados y domingos");
    expect(describeWeekdays("135")).toBe("Lunes, miércoles y viernes");
  });

  it("feriados, horas y fechas", () => {
    expect(
      describeWindow({
        ...base,
        weekdays: "6",
        holidayMode: "include",
        timeFrom: null,
        timeTo: null,
      }),
    ).toBe("Sábados y feriados");
    expect(
      describeWindow({
        ...base,
        weekdays: "",
        holidayMode: "include",
        timeFrom: null,
        timeTo: null,
      }),
    ).toBe("Solo feriados");
    expect(
      describeWindow({
        ...base,
        weekdays: "1234",
        holidayMode: "exclude",
        timeFrom: null,
        timeTo: null,
      }),
    ).toBe("Lunes a jueves, no feriados");
    expect(describeTime({ timeFrom: "10:30", timeTo: "14:00" })).toBe("de 10:30 a 14");
    expect(describeDates({ dateFrom: "2027-01-01", dateTo: null })).toBe("desde el 01/01/2027");
    expect(describeDates({ dateFrom: null, dateTo: "2026-12-31" })).toBe("hasta el 31/12/2026");
    expect(describeDates({ dateFrom: "2026-12-01", dateTo: "2026-12-31" })).toBe(
      "del 01/12/2026 al 31/12/2026",
    );
    expect(describeWindow({ ...base, dateTo: "2026-12-31" })).toBe(
      "Lunes a viernes · de 10 a 15 · hasta el 31/12/2026",
    );
  });
});
