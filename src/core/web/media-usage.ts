import { catalogMediaUsage } from "../catalog/media-usage";
import type { DbExecutor } from "../db/client";
import { bannerMediaUsage } from "./banner-store";
import { pageMediaUsage } from "./page-store";

/**
 * Dónde se usa un medio. Un medio **en uso no se puede borrar**: borrarlo dejaría una imagen rota en la
 * web. Cada función devuelve los nombres de lo que usa el medio (por ejemplo, el título de una página
 * o de un banner), contando borradores y versiones publicadas. Cada tarea que empiece a usar medios
 * (el menú editable) suma acá su chequeo; sin esa línea, su prueba de "no se borra" falla.
 */
export type MediaUsageCheck = (db: DbExecutor, mediaId: string) => Promise<string[]>;

export const MEDIA_USAGE_CHECKS: MediaUsageCheck[] = [
  pageMediaUsage,
  bannerMediaUsage,
  catalogMediaUsage,
];

/** Lista de lo que usa un medio, de todos los chequeos. Vacía: no está en uso. */
export async function findMediaUsage(
  db: DbExecutor,
  mediaId: string,
  checks: readonly MediaUsageCheck[] = MEDIA_USAGE_CHECKS,
): Promise<string[]> {
  const lists = await Promise.all(checks.map((check) => check(db, mediaId)));
  return lists.flat();
}
