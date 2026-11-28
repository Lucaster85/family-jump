import { newId } from "../../src/core/ids";

/**
 * Fábricas de datos de prueba. Cada tabla nueva suma la suya acá, con valores válidos por defecto
 * y la posibilidad de pisar lo que importe en cada prueba. Nunca llevan datos reales.
 */
export function actorId(): string {
  return newId();
}
