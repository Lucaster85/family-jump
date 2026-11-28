import { customType, datetime } from "drizzle-orm/mysql-core";
import { newId } from "../ids";

/**
 * Columnas comunes de todas las tablas. Se definen UNA sola vez acá y se suman a cada tabla.
 *
 * - Clave primaria: ULID en `CHAR(26)`, ASCII con comparación binaria.
 * - Auditoría mínima (U9): `created_at`, `updated_at` (`DATETIME(3)`, UTC), `created_by`, `updated_by`.
 *   `created_by` y `updated_by` guardan quién actuó (id del personal o del usuario); vacío es "el sistema".
 *   No llevan clave foránea.
 * - Las tablas que se archivan suman además `archived_at` (`archivedColumn`).
 */

/** Identificador: `CHAR(26)`, ASCII, comparación binaria. */
const idType = customType<{ data: string; driverData: string }>({
  dataType: () => "char(26) character set ascii collate ascii_bin",
});

/** Columna de referencia a un identificador (para claves foráneas y actores). */
export const idColumn = (name: string) => idType(name);

/** Clave primaria de una tabla: `id`, con el ULID generado en el código. */
export const primaryKeyColumn = () =>
  idType("id")
    .primaryKey()
    .$defaultFn(() => newId());

/** `DATETIME(3)` en UTC. */
export const dateTimeColumn = (name: string) => datetime(name, { mode: "date", fsp: 3 });

/** Las cuatro columnas de auditoría. Cada tabla las suma con `...auditColumns()`. */
export const auditColumns = () => ({
  createdAt: dateTimeColumn("created_at")
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: dateTimeColumn("updated_at")
    .notNull()
    .$defaultFn(() => new Date())
    .$onUpdateFn(() => new Date()),
  createdBy: idColumn("created_by"),
  updatedBy: idColumn("updated_by"),
});

/** Para las tablas que se archivan en vez de borrarse. */
export const archivedColumn = () => dateTimeColumn("archived_at");

/** Nombres de las columnas de auditoría, para la prueba estructural (P2). */
export const AUDIT_COLUMN_NAMES = ["created_at", "updated_at", "created_by", "updated_by"] as const;
