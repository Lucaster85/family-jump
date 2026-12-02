import { z } from "zod";
import { DEFAULT_TIME_ZONE, businessDate, isValidDateOnly, nowUtc } from "../dates";
import {
  DOCUMENT_HINTS,
  DOCUMENT_TYPES,
  digitCount,
  isValidDocument,
  normalizeDocument,
} from "./normalize";

/**
 * Validación de los datos de clientes y participantes (plan de la etapa 2, paso C1). La usan las
 * acciones del sistema interno y las del portal del cliente: los mismos límites en los dos lados.
 */

export const RELATIONSHIPS = ["self", "parent", "guardian", "other"] as const;
export type Relationship = (typeof RELATIONSHIPS)[number];

export const RELATIONSHIP_LABELS: Record<Relationship, string> = {
  self: "Es el mismo adulto",
  parent: "Hijo o hija",
  guardian: "A su cargo (tutor)",
  other: "Otro",
};

/** Las relaciones que se eligen al cargar un chico (`self` lo crea el interruptor "También salta"). */
export const CHILD_RELATIONSHIPS = ["parent", "guardian", "other"] as const;

export const MAX_CHILDREN_PER_FORM = 10;
export const MAX_NOTES_LENGTH = 2000;

const name = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `Falta el ${label}`)
    .max(80, `El ${label} tiene como máximo 80 caracteres`);

const optionalText = (max: number) => z.string().trim().max(max).optional().default("");

/** Fecha de nacimiento "AAAA-MM-DD": real, no futura y no anterior a 1900. */
export function birthDateSchema(today: () => string) {
  return z
    .string()
    .trim()
    .refine(isValidDateOnly, "La fecha de nacimiento no es válida")
    .refine((value) => value >= "1900-01-01", "La fecha de nacimiento no es válida")
    .refine((value) => value <= today(), "La fecha de nacimiento no puede ser futura");
}

const documentFields = {
  documentType: z.enum(DOCUMENT_TYPES).optional().default("dni"),
  documentNumber: optionalText(30),
};

/** Verifica el documento según su tipo (si se escribió). */
function checkDocument(
  value: { documentType: (typeof DOCUMENT_TYPES)[number]; documentNumber: string },
  ctx: z.RefinementCtx,
) {
  if (!value.documentNumber) return;
  if (!isValidDocument(value.documentType, normalizeDocument(value.documentNumber)))
    ctx.addIssue({
      code: "custom",
      path: ["documentNumber"],
      message: DOCUMENT_HINTS[value.documentType],
    });
}

/** Datos de un cliente (el adulto responsable). */
export function customerInputSchema(today: () => string) {
  return z
    .object({
      firstName: name("nombre"),
      lastName: name("apellido"),
      ...documentFields,
      phone: optionalText(40).refine(
        (value) => !value || digitCount(value) >= 8,
        "El teléfono tiene que tener al menos 8 números",
      ),
      email: z
        .string()
        .trim()
        .max(190)
        .optional()
        .default("")
        .refine((value) => !value || z.email().safeParse(value).success, "El email no es válido"),
      birthDate: z
        .string()
        .trim()
        .optional()
        .default("")
        .pipe(z.union([z.literal(""), birthDateSchema(today)])),
      notes: optionalText(MAX_NOTES_LENGTH),
    })
    .superRefine((value, ctx) => {
      checkDocument(value, ctx);
      if (!value.phone && !value.email && !value.documentNumber)
        ctx.addIssue({
          code: "custom",
          path: ["phone"],
          message:
            "Cargá al menos el teléfono, el email o el documento, para encontrarlo la próxima vez",
        });
    });
}
export type CustomerInput = z.infer<ReturnType<typeof customerInputSchema>>;

/** Datos de un participante (quien salta). La fecha de nacimiento es obligatoria (K5). */
export function participantInputSchema(today: () => string) {
  return z
    .object({
      firstName: name("nombre"),
      lastName: name("apellido"),
      birthDate: birthDateSchema(today),
      ...documentFields,
      notes: optionalText(MAX_NOTES_LENGTH),
    })
    .superRefine(checkDocument);
}
export type ParticipantInput = z.infer<ReturnType<typeof participantInputSchema>>;

/** Un chico cargado junto con su responsable, con la relación entre los dos. */
export function childInputSchema(today: () => string) {
  return z.object({
    participant: participantInputSchema(today),
    relationship: z.enum(CHILD_RELATIONSHIPS).default("parent"),
  });
}
export type ChildInput = z.infer<ReturnType<typeof childInputSchema>>;

/** Hoy, como fecha de la Argentina: para que una fecha de nacimiento no sea futura. */
export const todayInArgentina = () => businessDate(nowUtc(), DEFAULT_TIME_ZONE);
