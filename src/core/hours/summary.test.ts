import { describe, expect, it } from "vitest";
import { summarizeWeek } from "./summary";

const day = (weekday: number, opensAt: string, closesAt: string) => ({
  weekday,
  opensAt,
  closesAt,
});

describe("summarizeWeek", () => {
  it("junta los días consecutivos con el mismo horario", () => {
    expect(
      summarizeWeek([
        day(1, "10:00:00", "20:00:00"),
        day(2, "10:00", "20:00"),
        day(3, "10:00", "20:00"),
        day(4, "10:00", "20:00"),
        day(5, "10:00", "22:00"),
        day(6, "10:00", "22:00"),
        day(7, "12:00", "20:00"),
      ]),
    ).toEqual([
      { days: "Lun a Jue", hours: "10:00 a 20:00" },
      { days: "Vie y Sáb", hours: "10:00 a 22:00" },
      { days: "Domingo", hours: "12:00 a 20:00" },
    ]);
  });

  it("omite los días cerrados y no junta lo que está separado por un cierre", () => {
    expect(summarizeWeek([day(1, "10:00", "20:00"), day(3, "10:00", "20:00")])).toEqual([
      { days: "Lunes", hours: "10:00 a 20:00" },
      { days: "Miércoles", hours: "10:00 a 20:00" },
    ]);
    expect(summarizeWeek([])).toEqual([]);
  });

  it("muestra los tramos partidos del día, ordenados", () => {
    expect(summarizeWeek([day(2, "18:00", "22:00"), day(2, "10:00", "14:00")])).toEqual([
      { days: "Martes", hours: "10:00 a 14:00 y 18:00 a 22:00" },
    ]);
  });
});
