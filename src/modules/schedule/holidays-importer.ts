import { eq } from "drizzle-orm";
import { audit, auditActorOf } from "@/core/audit";
import { holidays } from "@/core/db/schema";
import { defineImporter } from "@/core/imports";
import { newId } from "@/core/ids";

/** Acepta "AAAA-MM-DD" o "DD/MM/AAAA" y devuelve "AAAA-MM-DD", o `null` si no es una fecha real. */
export function parseHolidayDate(text: string): string | null {
  const trimmed = text.trim();
  let year: number, month: number, day: number;
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
  if (match) [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  else if ((match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(trimmed)))
    [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  else return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  )
    return null;
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Primer importador real del sistema: carga feriados con dos columnas (fecha y nombre). Si la fecha
 * ya existe, actualiza el nombre. La carga inicial de feriados reales la hacemos nosotros con este
 * importador (D8): ni el código ni las pruebas traen fechas reales.
 */
export const holidaysImporter = defineImporter<{ date: string; name: string }>({
  type: "holidays",
  label: "Feriados",
  permission: "settings.manage",
  columns: [
    { key: "date", label: "Fecha", required: true },
    { key: "name", label: "Nombre", required: true },
  ],
  validateRow: (row) => {
    const errors: { column: string; message: string }[] = [];
    const date = parseHolidayDate(row.date);
    if (!date)
      errors.push({
        column: "Fecha",
        message: "No es una fecha válida (usá AAAA-MM-DD o DD/MM/AAAA).",
      });
    if (!row.name) errors.push({ column: "Nombre", message: "Falta el nombre." });
    else if (row.name.length > 100)
      errors.push({
        column: "Nombre",
        message: "El nombre es demasiado largo (máximo 100 caracteres).",
      });
    return errors.length
      ? { ok: false, errors }
      : { ok: true, value: { date: date!, name: row.name } };
  },
  save: async (tx, rows, context) => {
    let created = 0;
    let updated = 0;
    for (const row of rows) {
      const [existing] = await tx
        .select()
        .from(holidays)
        .where(eq(holidays.date, row.date))
        .limit(1);
      if (existing) {
        if (existing.name !== row.name) {
          await tx.update(holidays).set({ name: row.name }).where(eq(holidays.id, existing.id));
          updated += 1;
        }
      } else {
        await tx.insert(holidays).values({ id: newId(), date: row.date, name: row.name });
        created += 1;
      }
    }
    await audit(tx, {
      actor: context.actorId
        ? auditActorOf({ staffMemberId: context.actorId, userId: null })
        : { type: "system" },
      action: "holidays.imported",
      entityType: "import_job",
      entityId: context.importJobId,
      after: { created, updated },
    });
  },
});
