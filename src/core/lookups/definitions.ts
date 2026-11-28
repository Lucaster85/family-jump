// Los lookups se definen acá, con `defineLookup`, a medida que existen sus tablas.
// Importar este archivo los registra. Etapa 0: locations y holidays (P13); roles y staff-members (P14).
import { and, asc, eq, isNull, like } from "drizzle-orm";
import { holidays, locations } from "../db/schema";
import { defineLookup } from "./lookups";

/** Sedes activas. Solo identificador, nombre y si está activa. */
defineLookup({
  key: "locations",
  fields: ["id", "name", "active"],
  query: async ({ db, q, limit }) => {
    const rows = await db
      .select({ id: locations.id, name: locations.name })
      .from(locations)
      .where(
        and(
          eq(locations.isActive, true),
          isNull(locations.archivedAt),
          q ? like(locations.name, `%${q}%`) : undefined,
        ),
      )
      .orderBy(asc(locations.name))
      .limit(limit);
    return rows.map((row) => ({ ...row, active: true }));
  },
});

/** Feriados cargados: identificador, nombre y la fecha como código. */
defineLookup({
  key: "holidays",
  fields: ["id", "name", "code"],
  query: async ({ db, q, limit }) => {
    const rows = await db
      .select({ id: holidays.id, name: holidays.name, date: holidays.date })
      .from(holidays)
      .where(q ? like(holidays.name, `%${q}%`) : undefined)
      .orderBy(asc(holidays.date))
      .limit(limit);
    return rows.map((row) => ({ id: row.id, name: row.name, code: row.date }));
  },
});
