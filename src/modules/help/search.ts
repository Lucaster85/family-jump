import type { HelpTopic } from "@/content/help";

/** Quita acentos y mayúsculas: "Día" y "dia" son lo mismo. */
export function normalizeText(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

/**
 * Buscador de la ayuda: por título y palabras clave, ignorando mayúsculas y acentos. Cada palabra que
 * escribe la persona tiene que estar en el título o en alguna palabra clave (por prefijo: "horar"
 * encuentra "Horarios"). Los que coinciden en el título van primero.
 */
export function searchHelp(topics: readonly HelpTopic[], query: string): HelpTopic[] {
  const words = normalizeText(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...topics];
  const scored: { topic: HelpTopic; score: number }[] = [];
  for (const topic of topics) {
    const title = normalizeText(topic.title);
    const keywords = topic.keywords.map(normalizeText);
    let score = 0;
    let matchesAll = true;
    for (const word of words) {
      const inTitle =
        title.split(/[^a-z0-9ñ]+/).some((part) => part.startsWith(word)) || title.includes(word);
      const inKeywords = keywords.some((keyword) => keyword.includes(word));
      if (!inTitle && !inKeywords) {
        matchesAll = false;
        break;
      }
      score += inTitle ? 2 : 1;
    }
    if (matchesAll) scored.push({ topic, score });
  }
  return scored.sort((a, b) => b.score - a.score).map((entry) => entry.topic);
}

/** Pasa un patrón de pantalla (`/admin/permisos/[permiso]`) a una expresión que reconoce direcciones reales. */
function screenRegex(pattern: string): RegExp {
  const source = pattern
    .split("/")
    .map((part) => (/^\[.+\]$/.test(part) ? "[^/]+" : part.replace(/[.*+?^${}()|\\]/g, "\\$&")))
    .join("/");
  return new RegExp(`^${source}/?$`);
}

/** El tema que documenta la pantalla de esta dirección (para el botón de ayuda), o `undefined`. */
export function findTopicForScreen(
  topics: readonly HelpTopic[],
  pathname: string,
): HelpTopic | undefined {
  const clean = pathname.split("?")[0];
  return topics.find((topic) => topic.screens.some((screen) => screenRegex(screen).test(clean)));
}

export function groupByCategory(
  topics: readonly HelpTopic[],
): { category: string; topics: HelpTopic[] }[] {
  const groups = new Map<string, HelpTopic[]>();
  for (const topic of topics)
    groups.set(topic.category, [...(groups.get(topic.category) ?? []), topic]);
  return [...groups.entries()].map(([category, items]) => ({ category, topics: items }));
}
