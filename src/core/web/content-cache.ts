/**
 * Caché en memoria del contenido público de la web (`docs/08`, sección 4; plan de la etapa 1, W9).
 *
 * Las páginas se arman **en cada pedido** (la política de seguridad con `nonce` no deja que sean
 * estáticas), así que lo que se lee de la base se guarda unos segundos para que una visita no cueste una
 * consulta. Reglas:
 * - **Vence solo** a los 30 segundos (o antes, si el contenido cambia a una hora conocida: por ejemplo,
 *   cuando empieza o termina un banner).
 * - **Se vacía entero** apenas se publica, se despublica, se borra una página, o cambia un banner, el menú,
 *   los datos del negocio o los horarios (`invalidateWebContent`, que llaman las acciones).
 * - Es **por proceso**: con más de una instancia del servidor, otra instancia puede mostrar lo anterior
 *   hasta 30 segundos. Es el techo de desactualización.
 * - Nunca guarda un error, ni lo que se estaba leyendo cuando algo se vació.
 */

const DEFAULT_TTL_MS = 30_000;
const MAX_ENTRIES = 500;

interface Entry {
  value: unknown;
  expiresAt: number;
}

let ttlMs = DEFAULT_TTL_MS;
let clock: () => number = () => Date.now();
let generation = 0;
const entries = new Map<string, Entry>();
const inflight = new Map<string, Promise<unknown>>();

/** Vacía todo el contenido guardado. Lo llaman las acciones que cambian lo que ve el público. */
export function invalidateWebContent(): void {
  generation++;
  entries.clear();
  inflight.clear();
}

/** Para las pruebas: cambia el tiempo de vida (0 = sin caché) y vacía. */
export function setContentCacheTtl(ms: number): void {
  ttlMs = ms;
  invalidateWebContent();
}

/** Para las pruebas: reloj propio. Sin argumento, el real. */
export function setContentCacheClock(next?: () => number): void {
  clock = next ?? (() => Date.now());
  invalidateWebContent();
}

export interface CacheLoad<T> {
  value: T;
  /** Si el contenido va a cambiar a una hora conocida, el instante: no se usa después de eso. */
  validUntil?: Date | null;
}

/** Devuelve lo guardado bajo `key` si sigue vigente; si no, lo lee con `loader` y lo guarda. */
export async function cachedContent<T>(
  key: string,
  loader: () => Promise<CacheLoad<T>>,
): Promise<T> {
  if (ttlMs <= 0) return (await loader()).value;
  const now = clock();
  const hit = entries.get(key);
  if (hit && now < hit.expiresAt) return hit.value as T;
  const pending = inflight.get(key);
  if (pending) return (await pending) as T;

  const startedIn = generation;
  const loading = (async () => {
    const loaded = await loader();
    // Si mientras se leía se vació la caché (alguien publicó), lo leído puede estar viejo: no se guarda.
    if (startedIn === generation) {
      const limit = loaded.validUntil ? loaded.validUntil.getTime() : Infinity;
      const expiresAt = Math.min(clock() + ttlMs, limit);
      if (expiresAt > clock()) {
        if (entries.size >= MAX_ENTRIES) {
          const oldest = entries.keys().next().value;
          if (oldest !== undefined) entries.delete(oldest);
        }
        entries.delete(key);
        entries.set(key, { value: loaded.value, expiresAt });
      }
    }
    return loaded.value;
  })();
  inflight.set(key, loading);
  try {
    return await loading;
  } finally {
    if (inflight.get(key) === loading) inflight.delete(key);
  }
}
