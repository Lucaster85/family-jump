import { matchesWindow, type UseWindow } from "../pricing/window";

/**
 * Franjas (plan de la etapa 4, sección 4.2). Funciones puras.
 *
 * Paso RS1: `resolveTemplate`, qué capacidad y qué recambio tiene una zona a una hora (A2).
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
