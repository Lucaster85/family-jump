import { z } from "zod";
import { DEFAULT_TIME_ZONE } from "@/core/dates";

export const idSchema = z.string().length(26);
const text = (max: number) => z.string().trim().max(max);
const optionalText = (max: number) =>
  text(max)
    .optional()
    .transform((v) => v || null);

/** Fecha "AAAA-MM-DD" que existe en el calendario. */
export const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Ingresá una fecha válida")
  .refine((value) => {
    const [y, m, d] = value.split("-").map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
  }, "Esa fecha no existe");

export const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Ingresá una hora como 14:30");

export const timeZoneSchema = z.string().refine((value) => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}, "Zona horaria inválida");

export const locationInput = z.object({
  id: idSchema.optional(),
  name: text(120).min(1, "Falta el nombre"),
  address: optionalText(255),
  phone: optionalText(40),
  timezone: timeZoneSchema.default(DEFAULT_TIME_ZONE),
  latitude: z
    .string()
    .regex(/^-?\d{1,2}(\.\d{1,6})?$/)
    .optional()
    .or(z.literal(""))
    .transform((v) => v || null),
  longitude: z
    .string()
    .regex(/^-?\d{1,3}(\.\d{1,6})?$/)
    .optional()
    .or(z.literal(""))
    .transform((v) => v || null),
  isActive: z.boolean().default(true),
});

export const dayHoursInput = z.object({
  locationId: idSchema,
  weekday: z.number().int().min(1).max(7),
  /** Sin tramos: el día queda cerrado. */
  ranges: z.array(z.object({ opensAt: timeSchema, closesAt: timeSchema })).max(6),
});

export const holidayInput = z.object({
  id: idSchema.optional(),
  date: dateSchema,
  name: text(100).min(1, "Falta el nombre"),
});

export const calendarExceptionInput = z.object({
  locationId: idSchema,
  date: dateSchema,
  type: z.enum(["closed", "special_hours"]),
  opensAt: timeSchema.nullable().optional(),
  closesAt: timeSchema.nullable().optional(),
  description: optionalText(255),
});
