/**
 * Medios de la web: lógica pura (sin base de datos). Las imágenes se guardan en tres anchos; los
 * videos son de YouTube o Vimeo y se guardan **solo por identificador** (nunca se acepta HTML,
 * `iframe` ni una dirección libre: `docs/14`, sección 7).
 */

export type VideoProvider = "youtube" | "vimeo";

export interface ParsedVideo {
  provider: VideoProvider;
  id: string;
}

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_ID = /^\d{6,12}$/;
const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
]);

/**
 * Saca el proveedor y el identificador de la dirección de un video. Acepta solo `https:` y estos
 * formatos: `youtube.com/watch?v=…`, `youtu.be/…`, `youtube.com/embed|shorts|live/…`,
 * `vimeo.com/…` y `player.vimeo.com/video/…`. Devuelve `null` con cualquier otra cosa.
 */
export function parseVideoUrl(raw: string): ParsedVideo | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  const host = url.hostname.toLowerCase();
  const parts = url.pathname.split("/").filter(Boolean);

  if (host === "youtu.be") {
    return parts.length >= 1 && YOUTUBE_ID.test(parts[0])
      ? { provider: "youtube", id: parts[0] }
      : null;
  }
  if (YOUTUBE_HOSTS.has(host)) {
    if (parts[0] === "watch") {
      const id = url.searchParams.get("v") ?? "";
      return YOUTUBE_ID.test(id) ? { provider: "youtube", id } : null;
    }
    if (["embed", "shorts", "live"].includes(parts[0]) && parts[1] && YOUTUBE_ID.test(parts[1]))
      return { provider: "youtube", id: parts[1] };
    return null;
  }
  if (host === "vimeo.com" || host === "www.vimeo.com") {
    return parts.length >= 1 && VIMEO_ID.test(parts[0])
      ? { provider: "vimeo", id: parts[0] }
      : null;
  }
  if (host === "player.vimeo.com") {
    return parts[0] === "video" && parts[1] && VIMEO_ID.test(parts[1])
      ? { provider: "vimeo", id: parts[1] }
      : null;
  }
  return null;
}

/** Dirección para incrustar el video, siempre armada por nosotros a partir del identificador. */
export function embedUrl(provider: VideoProvider, id: string): string {
  if (provider === "youtube") {
    if (!YOUTUBE_ID.test(id)) throw new Error("Identificador de YouTube inválido");
    return `https://www.youtube-nocookie.com/embed/${id}`;
  }
  if (!VIMEO_ID.test(id)) throw new Error("Identificador de Vimeo inválido");
  return `https://player.vimeo.com/video/${id}`;
}

/** Dirección para abrir el video en su sitio. */
export function watchUrl(provider: VideoProvider, id: string): string {
  return provider === "youtube"
    ? `https://www.youtube.com/watch?v=${id}`
    : `https://vimeo.com/${id}`;
}

export const MAX_TAGS = 10;
export const MAX_TAG_LENGTH = 40;

/** Pasa "cumples, verano , CUMPLES" a `["cumples", "verano"]`: sin vacíos ni repetidos (sin importar mayúsculas). */
export function normalizeTags(raw: string | readonly string[]): string[] {
  const list = typeof raw === "string" ? raw.split(",") : raw;
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of list) {
    const tag = entry.trim().replace(/\s+/g, " ");
    const key = tag.toLowerCase();
    if (!tag || seen.has(key)) continue;
    seen.add(key);
    result.push(tag.slice(0, MAX_TAG_LENGTH));
  }
  return result.slice(0, MAX_TAGS);
}

export interface MediaItemView {
  id: string;
  kind: "image" | "video_embed";
  altText: string;
  tags: string[];
  /** Imágenes: dirección del tamaño más cercano a 480 px (para miniaturas). */
  thumbnailUrl: string | null;
  /** Imágenes: dirección de la versión más grande. */
  fullUrl: string | null;
  /** Imágenes: todas las variantes (ancho y dirección), de menor a mayor, para `srcset`. */
  sources: { width: number; url: string }[];
  width: number | null;
  height: number | null;
  provider: VideoProvider | null;
  externalId: string | null;
}

/** Buscador de la biblioteca: por texto alternativo y etiquetas, sin importar mayúsculas ni acentos. */
export function filterMedia(
  items: readonly MediaItemView[],
  options: { query?: string; tag?: string; kind?: "image" | "video_embed" },
  normalize: (value: string) => string,
): MediaItemView[] {
  const words = normalize(options.query ?? "")
    .split(/\s+/)
    .filter(Boolean);
  const tag = options.tag ? normalize(options.tag) : "";
  return items.filter((item) => {
    if (options.kind && item.kind !== options.kind) return false;
    if (tag && !item.tags.some((entry) => normalize(entry) === tag)) return false;
    if (words.length === 0) return true;
    const haystack = normalize(`${item.altText} ${item.tags.join(" ")}`);
    return words.every((word) => haystack.includes(word));
  });
}

/** Todas las etiquetas en uso, sin repetir, ordenadas. */
export function allTags(items: readonly MediaItemView[]): string[] {
  const byKey = new Map<string, string>();
  for (const item of items)
    for (const tag of item.tags)
      if (!byKey.has(tag.toLowerCase())) byKey.set(tag.toLowerCase(), tag);
  return [...byKey.values()].sort((a, b) => a.localeCompare(b, "es"));
}
