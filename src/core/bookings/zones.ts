import { z } from "zod";
import { isNameTaken } from "../catalog/categories";
import { useWindowSchema } from "../pricing/window";

/**
 * Zonas y reglas de aforo (plan de la etapa 4, paso RS1): validaciones puras.
 */

/** Error esperado del módulo de reservas: su mensaje se muestra tal cual. */
export class BookingError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "BookingError";
  }
}

export const ZONE_NAME_MAX = 60;
export const MAX_SLOT_TEMPLATES = 20;
export const MIN_CAPACITY = 1;
export const MAX_CAPACITY = 2000;
export const DEFAULT_TURNOVER_MINUTES = 10;

/** Colores del tablero, de los del tema (A1). */
export const ZONE_COLORS = ["blue", "green", "orange", "purple", "pink", "teal"] as const;
export type ZoneColor = (typeof ZONE_COLORS)[number];
export const ZONE_COLOR_LABELS: Record<ZoneColor, string> = {
  blue: "Azul",
  green: "Verde",
  orange: "Naranja",
  purple: "Violeta",
  pink: "Rosa",
  teal: "Turquesa",
};

/** Recambios posibles: de 5 a 30 minutos, de a 5. */
export const TURNOVER_OPTIONS = [5, 10, 15, 20, 25, 30] as const;

const name = z
  .string()
  .trim()
  .min(1, "Falta el nombre")
  .max(ZONE_NAME_MAX, `El nombre tiene hasta ${ZONE_NAME_MAX} caracteres`);

const capacity = z.coerce
  .number({ error: "La capacidad tiene que ser un número" })
  .int("La capacidad es un número entero")
  .min(MIN_CAPACITY, `La capacidad va de ${MIN_CAPACITY} a ${MAX_CAPACITY.toLocaleString("es-AR")}`)
  .max(
    MAX_CAPACITY,
    `La capacidad va de ${MIN_CAPACITY} a ${MAX_CAPACITY.toLocaleString("es-AR")}`,
  );

const turnover = z.coerce
  .number({ error: "El recambio tiene que ser un número" })
  .int()
  .refine(
    (value) => (TURNOVER_OPTIONS as readonly number[]).includes(value),
    "El recambio va de 5 a 30 minutos, de a 5",
  );

export const zoneInputSchema = z.object({
  locationId: z.string().length(26),
  name,
  capacity,
  turnoverMinutes: turnover.default(DEFAULT_TURNOVER_MINUTES),
  color: z.enum(ZONE_COLORS).default("blue"),
});
export type ZoneInput = z.infer<typeof zoneInputSchema>;

/** Capacidad y recambio de una regla: al menos uno de los dos (vacío: el de la zona). */
export const slotTemplateInputSchema = z
  .intersection(
    z.object({
      name,
      capacity: capacity.nullable().default(null),
      turnoverMinutes: turnover.nullable().default(null),
    }),
    useWindowSchema,
  )
  .superRefine((value, ctx) => {
    if (value.capacity === null && value.turnoverMinutes === null)
      ctx.addIssue({
        code: "custom",
        path: ["capacity"],
        message: "Poné la capacidad, el recambio o los dos.",
      });
  });
export type SlotTemplateInput = z.infer<typeof slotTemplateInputSchema>;

/** Nombre de zona único entre las no archivadas de la sede (sin distinguir mayúsculas ni acentos). */
export function checkZoneName(
  value: string,
  others: readonly { id: string; name: string }[],
  exceptId?: string,
): void {
  if (isNameTaken(value, others, exceptId))
    throw new BookingError("name_taken", "Ya hay una zona con ese nombre en esta sede.");
}

/** "60 lugares · recambio 10 min". */
export function describeZone(zone: { capacity: number; turnoverMinutes: number }): string {
  return `${zone.capacity.toLocaleString("es-AR")} ${zone.capacity === 1 ? "lugar" : "lugares"} · recambio ${zone.turnoverMinutes} min`;
}

/** "Se usa la primera que coincide; si ninguna coincide, 60 lugares y 10 minutos de recambio". */
export function describeFallback(zone: { capacity: number; turnoverMinutes: number }): string {
  return `Se usa la primera que coincide; si ninguna coincide, ${zone.capacity.toLocaleString("es-AR")} ${zone.capacity === 1 ? "lugar" : "lugares"} y ${zone.turnoverMinutes} minutos de recambio.`;
}

/** El motivo por el que no se puede archivar una zona, o `null`. */
export function archiveZoneBlocker(usage: {
  jumps: number;
  bookedFutureSlots: number;
}): string | null {
  if (usage.jumps > 0)
    return `La ${usage.jumps === 1 ? "usa 1 salto" : `usan ${usage.jumps} saltos`}: pasalos a otra zona antes.`;
  if (usage.bookedFutureSlots > 0)
    return "Tiene franjas futuras con reservas: cancelalas o pasalas a otro día antes.";
  return null;
}
