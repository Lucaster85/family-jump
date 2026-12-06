import { fromLocalInput } from "../dates";
import { matchesWindow, type UseWindow } from "../pricing/window";

/**
 * Franjas (plan de la etapa 4, sección 4.2). Funciones puras.
 *
 * Paso RS1: `resolveTemplate`, qué capacidad y qué recambio tiene una zona a una hora (A2).
 * Paso RS2: `planSlots` (las franjas de un día) y `blockedSeatsFor` (los lugares bloqueados).
 */

export interface ZoneCapacityData {
  id: string;
  capacity: number;
  turnoverMinutes: number;
}

export interface SlotTemplateData extends UseWindow {
  id: string;
  name: string;
  capacity: number | null;
  turnoverMinutes: number | null;
  position: number;
  archived?: boolean;
}

export interface ResolvedCapacity {
  capacity: number;
  turnoverMinutes: number;
  /** La regla que ganó, o `null` si valen los de la zona. */
  templateId: string | null;
  templateName: string | null;
}

/**
 * La primera regla de aforo de la zona (en el orden de la lista y no archivada) cuya ventana coincide
 * con el inicio de la franja: fechas, días, feriado y hora en [desde, hasta). Capacidad y recambio
 * salen de la regla o, si no los tiene, de la zona.
 */
export function resolveTemplate(params: {
  zone: ZoneCapacityData;
  templates: readonly SlotTemplateData[];
  /** Fecha y hora del negocio del inicio de la franja ("AAAA-MM-DD", "HH:MM"). */
  date: string;
  time: string;
  isHoliday: boolean;
}): ResolvedCapacity {
  const { zone, templates, date, time, isHoliday } = params;
  const winner = [...templates]
    .filter((template) => !template.archived)
    .sort((a, b) => a.position - b.position)
    .find((template) => matchesWindow(template, { date, time, isHoliday }));
  return {
    capacity: winner?.capacity ?? zone.capacity,
    turnoverMinutes: winner?.turnoverMinutes ?? zone.turnoverMinutes,
    templateId: winner?.id ?? null,
    templateName: winner?.name ?? null,
  };
}

// ── Planear las franjas de un día (sección 4.2) ───────────────────────────────

export const SLOT_MINUTES = 60;

export interface PlanZone extends ZoneCapacityData {
  /** Solo las zonas activas y no archivadas de la sede generan franjas. */
  archived?: boolean;
}

export interface PlannedSlot {
  zoneId: string;
  businessDate: string;
  /** Hora local de inicio, "HH:MM". */
  time: string;
  startsAt: Date;
  endsAt: Date;
  capacity: number;
  turnoverMinutes: number;
}

const pad = (value: number) => String(value).padStart(2, "0");
const hhmm = (minutes: number) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;

/** Las horas en punto de un tramo: `H ≥ apertura` y `H + 60 ≤ cierre`. */
export function slotHours(range: { opensAt: string; closesAt: string }): string[] {
  const opens = minutesOfTime(range.opensAt);
  const closes = minutesOfTime(range.closesAt);
  const hours: string[] = [];
  for (let start = Math.ceil(opens / 60) * 60; start + SLOT_MINUTES <= closes; start += 60)
    hours.push(hhmm(start));
  return hours;
}

function minutesOfTime(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

/**
 * Las franjas de un día de una sede: por cada tramo de apertura, las horas en punto que entran enteras;
 * por cada zona y hora, la capacidad y el recambio de la primera regla de aforo que coincide (o los de
 * la zona). Un día sin tramos no tiene franjas.
 */
export function planSlots(params: {
  date: string;
  zones: readonly PlanZone[];
  /** Reglas de aforo de cada zona. */
  templates: ReadonlyMap<string, readonly SlotTemplateData[]>;
  /** Tramos de apertura del día ya resueltos (semana habitual o excepción). */
  openingRanges: readonly { opensAt: string; closesAt: string }[];
  /** Fechas ("AAAA-MM-DD") que son feriado. */
  holidays: ReadonlySet<string>;
  timeZone: string;
}): PlannedSlot[] {
  const { date, zones, templates, openingRanges, holidays, timeZone } = params;
  const isHoliday = holidays.has(date);
  const hours = [...openingRanges]
    .sort((a, b) => minutesOfTime(a.opensAt) - minutesOfTime(b.opensAt))
    .flatMap(slotHours);
  const slots: PlannedSlot[] = [];
  for (const zone of zones) {
    if (zone.archived) continue;
    for (const time of hours) {
      const resolved = resolveTemplate({
        zone,
        templates: templates.get(zone.id) ?? [],
        date,
        time,
        isHoliday,
      });
      const startsAt = fromLocalInput(`${date}T${time}`, timeZone);
      slots.push({
        zoneId: zone.id,
        businessDate: date,
        time,
        startsAt,
        endsAt: new Date(startsAt.getTime() + SLOT_MINUTES * 60_000),
        capacity: resolved.capacity,
        turnoverMinutes: resolved.turnoverMinutes,
      });
    }
  }
  return slots;
}

/** "15:00 a 15:50": el salto termina `recambio` minutos antes de la hora siguiente. */
export function jumpRangeText(time: string, turnoverMinutes: number): string {
  const start = minutesOfTime(time);
  return `${hhmm(start)} a ${hhmm(start + SLOT_MINUTES - turnoverMinutes)}`;
}

// ── Bloqueos (A6) ───────────────────────────────────────────────────────────

export interface BlockData {
  id: string;
  zoneId: string | null;
  dateFrom: string;
  dateTo: string;
  /** "HH:MM" o vacío (todo el día). */
  timeFrom: string | null;
  timeTo: string | null;
  /** Vacío: cierre. */
  seats: number | null;
  reason?: string;
  archived?: boolean;
}

/** ¿El bloqueo toca la franja? Zona (o todas), fecha entre desde y hasta, e inicio en [desde, hasta). */
export function blockCovers(
  block: BlockData,
  slot: { zoneId: string; businessDate: string; time: string },
): boolean {
  if (block.archived) return false;
  if (block.zoneId && block.zoneId !== slot.zoneId) return false;
  if (slot.businessDate < block.dateFrom || slot.businessDate > block.dateTo) return false;
  if (!block.timeFrom || !block.timeTo) return true;
  const minute = minutesOfTime(slot.time);
  return minute >= minutesOfTime(block.timeFrom) && minute < minutesOfTime(block.timeTo);
}

/**
 * Lugares bloqueados de una franja: toda su capacidad si un bloqueo activo la cierra; si no, la suma de
 * los lugares de los bloqueos que la tocan, con tope en la capacidad.
 */
export function blockedSeatsFor(
  slot: { zoneId: string; businessDate: string; time: string; capacity: number },
  blocks: readonly BlockData[],
): number {
  const covering = blocks.filter((block) => blockCovers(block, slot));
  if (covering.some((block) => block.seats === null)) return slot.capacity;
  const total = covering.reduce((sum, block) => sum + (block.seats ?? 0), 0);
  return Math.min(slot.capacity, total);
}
