import { normalizeTime } from "./rules";

export interface WeekdayRange {
  /** 1 = lunes … 7 = domingo. */
  weekday: number;
  opensAt: string;
  closesAt: string;
}

const DAY_NAMES = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const DAY_SHORT = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

export interface HoursLine {
  days: string;
  hours: string;
}

/**
 * Resume el horario habitual de la semana en líneas cortas para mostrar en la web:
 * los días consecutivos con el mismo horario se juntan ("Lun a Vie 10:00 a 20:00"); los días
 * sin horario se omiten (se entiende que está cerrado).
 */
export function summarizeWeek(ranges: WeekdayRange[]): HoursLine[] {
  const byDay = new Map<number, string>();
  for (let day = 1; day <= 7; day++) {
    const ofDay = ranges
      .filter((range) => range.weekday === day)
      .sort((a, b) => normalizeTime(a.opensAt).localeCompare(normalizeTime(b.opensAt)))
      .map((range) => `${normalizeTime(range.opensAt)} a ${normalizeTime(range.closesAt)}`);
    if (ofDay.length > 0) byDay.set(day, ofDay.join(" y "));
  }

  const lines: HoursLine[] = [];
  let day = 1;
  while (day <= 7) {
    const hours = byDay.get(day);
    if (!hours) {
      day++;
      continue;
    }
    let end = day;
    while (end < 7 && byDay.get(end + 1) === hours) end++;
    const days =
      end === day
        ? DAY_NAMES[day - 1]
        : end === day + 1
          ? `${DAY_SHORT[day - 1]} y ${DAY_SHORT[end - 1]}`
          : `${DAY_SHORT[day - 1]} a ${DAY_SHORT[end - 1]}`;
    lines.push({ days, hours });
    day = end + 1;
  }
  return lines;
}
