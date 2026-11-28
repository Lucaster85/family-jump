import { ulid } from "ulid";

/** Largo de todo identificador del sistema: `CHAR(26)`. */
export const ID_LENGTH = 26;

const ID_PATTERN = /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/;

/** Genera un ULID nuevo (clave primaria de toda tabla). Se ordena por fecha de creación. */
export function newId(seedTime?: number): string {
  return ulid(seedTime);
}

/** Indica si un texto tiene la forma de un ULID. */
export function isId(value: unknown): value is string {
  return typeof value === "string" && ID_PATTERN.test(value);
}
