import type { LineNeed } from "./rules";

/**
 * Disponibilidad (plan de la etapa 4, sección 4.3 y A16). Funciones puras.
 *
 * - **Lugar libre de una franja** = capacidad − bloqueados − ocupados + retenidas vencidas (nunca menos de
 *   cero): una retención vencida deja de contar sin esperar a la tarea que la limpia (U2).
 * - **Una línea** con `slot_count = N` que empieza a la hora `H` necesita las N franjas seguidas de su zona
 *   desde `H`, del mismo día de negocio, que existan, no estén fuera de horario y tengan lugar.
 * - **Vendible** según el canal (punto 8 de 2.3): la franja en curso se vende hasta N minutos después de
 *   empezar (recepción 20, la web 0: solo las que no empezaron). Y dentro del horizonte.
 */

export const HOUR_MS = 3_600_000;
/** Casi lleno: queda libre el 25 % o menos de la capacidad efectiva (A16). */
export const ALMOST_FULL_RATIO = 0.25;

export interface SlotView {
  id: string;
  zoneId: string;
  businessDate: string;
  startsAt: Date;
  capacity: number;
  blockedSeats: number;
  occupied: number;
  outsideHours: boolean;
  /** Personas de reservas retenidas vencidas que todavía figuran en `occupied`. */
  expiredHeld: number;
}

export type SlotStatus = "free" | "almost_full" | "full" | "blocked" | "outside_hours";

export const SLOT_STATUS_LABELS: Record<SlotStatus, string> = {
  free: "Libre",
  almost_full: "Casi lleno",
  full: "Completo",
  blocked: "Bloqueado",
  outside_hours: "Fuera de horario",
};

export function freeSeats(slot: Omit<SlotView, "id" | "zoneId" | "businessDate" | "startsAt">) {
  return Math.max(0, slot.capacity - slot.blockedSeats - slot.occupied + slot.expiredHeld);
}

export function slotStatus(slot: SlotView): SlotStatus {
  if (slot.outsideHours) return "outside_hours";
  const effective = slot.capacity - slot.blockedSeats;
  if (effective <= 0) return "blocked";
  const free = freeSeats(slot);
  if (free === 0) return "full";
  if (free <= effective * ALMOST_FULL_RATIO) return "almost_full";
  return "free";
}

/** ¿La franja que empieza a esa hora se vende en ese canal ahora? */
export function isSellable(startsAt: Date, now: Date, currentSlotMinutes: number): boolean {
  return startsAt.getTime() + currentSlotMinutes * 60_000 > now.getTime();
}

export interface HourOption {
  startsAt: Date;
  status: SlotStatus;
  /** Lo que queda en la franja más exigente para esta reserva (personas que todavía entran). */
  free: number;
  sellable: boolean;
  /** Por qué no se vende: "Ya empezó", "Completo", "Quedan 3", "Fuera de horario", "Bloqueado". */
  reason: string | null;
}

const key = (zoneId: string, at: number) => `${zoneId}|${at}`;

/**
 * Las horas de inicio posibles de un día para las líneas de una reserva (A11: todas arrancan a la misma
 * hora). Para cada hora se juntan las franjas que necesitan todas las líneas: si alguna falta o es de
 * otro día, esa hora no se ofrece. El estado es el peor de esas franjas; el libre, el de la más exigente.
 */
export function hourOptions(params: {
  needs: readonly Pick<LineNeed, "jump" | "persons">[];
  slots: readonly SlotView[];
  now: Date;
  currentSlotMinutes: number;
  /** Última fecha de negocio vendible (hoy + horizonte). */
  lastDate: string;
}): HourOption[] {
  const { needs, slots, now, currentSlotMinutes, lastDate } = params;
  const byKey = new Map(slots.map((slot) => [key(slot.zoneId, slot.startsAt.getTime()), slot]));
  const zonesNeeded = new Set(needs.map((n) => n.jump.zoneId));
  const starts = [
    ...new Set(slots.filter((s) => zonesNeeded.has(s.zoneId)).map((s) => s.startsAt.getTime())),
  ].sort((a, b) => a - b);
  const rank: Record<SlotStatus, number> = {
    free: 0,
    almost_full: 1,
    full: 2,
    blocked: 3,
    outside_hours: 4,
  };
  const options: HourOption[] = [];
  for (const start of starts) {
    // Personas por franja (dos líneas en la misma zona se suman).
    const required = new Map<string, { slot: SlotView; persons: number }>();
    let complete = true;
    let firstDate: string | null = null;
    for (const need of needs) {
      for (let i = 0; i < need.jump.slotCount; i++) {
        const slot = byKey.get(key(need.jump.zoneId, start + i * HOUR_MS));
        if (!slot || (firstDate !== null && slot.businessDate !== firstDate)) {
          complete = false;
          break;
        }
        firstDate ??= slot.businessDate;
        const entry = required.get(slot.id) ?? { slot, persons: 0 };
        entry.persons += need.persons;
        required.set(slot.id, entry);
      }
      if (!complete) break;
    }
    if (!complete || required.size === 0) continue;
    const entries = [...required.values()];
    let status: SlotStatus = "free";
    for (const { slot } of entries)
      if (rank[slotStatus(slot)] > rank[status]) status = slotStatus(slot);
    const free = Math.min(...entries.map(({ slot }) => freeSeats(slot)));
    const fits = entries.every(({ slot, persons }) => freeSeats(slot) >= persons);
    const started = !isSellable(new Date(start), now, currentSlotMinutes);
    const beyond = firstDate !== null && firstDate > lastDate;
    let reason: string | null = null;
    if (started) reason = "Ya empezó";
    else if (beyond) reason = "Todavía no se puede reservar";
    else if (status === "outside_hours") reason = "Fuera de horario";
    else if (status === "blocked") reason = "Bloqueado";
    else if (!fits) reason = free === 0 ? "Completo" : `Quedan ${free}`;
    if (!fits && status !== "outside_hours" && status !== "blocked") status = "full";
    options.push({
      startsAt: new Date(start),
      status,
      free,
      sellable: reason === null,
      reason,
    });
  }
  return options;
}

/** El estado de un día para el calendario: el mejor de sus horas vendibles; sin ninguna, completo o cerrado. */
export function dayStatus(options: readonly HourOption[]): SlotStatus | "closed" {
  const sellable = options.filter((o) => o.sellable);
  if (sellable.length === 0) return options.length === 0 ? "closed" : "full";
  return sellable.some((o) => o.status === "free") ? "free" : "almost_full";
}
