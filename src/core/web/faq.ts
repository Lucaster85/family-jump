import { normalizeText } from "../text";

/**
 * Preguntas frecuentes de la web, con dos fuentes (`docs/17`, sección 3.1). Este archivo es lógica
 * pura: junta lo que trae el sistema (en el código) con lo que está guardado (orden, visibilidad y
 * preguntas del local) y arma lo que se muestra.
 */

export interface SystemFaqSection {
  key: string;
  name: string;
}

export interface SystemFaq {
  key: string;
  section: string;
  question: string;
  /** Markdown acotado, con marcadores `{{valor}}` que salen de la configuración. */
  answer: string;
}

export interface FaqSectionRow {
  id: string;
  systemKey: string | null;
  name: string;
  sortOrder: number;
  visible: boolean;
}

export interface FaqItemRow {
  id: string;
  faqSectionId: string;
  systemKey: string | null;
  question: string | null;
  answer: string | null;
  sortOrder: number;
  visible: boolean;
}

export interface FaqEntry {
  id: string;
  source: "system" | "local";
  systemKey: string | null;
  question: string;
  answer: string;
  visible: boolean;
}

export interface FaqSection {
  id: string;
  systemKey: string | null;
  name: string;
  visible: boolean;
  entries: FaqEntry[];
}

/** Reemplaza `{{valor}}` por lo que haya en `values`. Un marcador desconocido queda vacío. */
export function fillTemplate(text: string, values: Record<string, string>): string {
  return text.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, name: string) => values[name] ?? "");
}

/** Los marcadores `{{valor}}` que usa un texto. */
export function templateTokens(text: string): string[] {
  return [...text.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g)].map((match) => match[1]);
}

const byOrder = <T extends { sortOrder: number; id: string }>(a: T, b: T) =>
  a.sortOrder - b.sortOrder || a.id.localeCompare(b.id);

/**
 * Junta las dos fuentes. Reglas (`docs/17`, 3.1):
 * - El local ordena todas, mezcladas como quiera: manda `sort_order`.
 * - Una pregunta nuestra **sin fila** todavía (nueva en esta versión) va **al final de su sección**.
 * - Una pregunta nuestra que el sistema ya no trae (o no corresponde mostrar) desaparece.
 * - El texto de las nuestras sale siempre del código, con los marcadores ya completados.
 */
export function mergeFaq(input: {
  systemSections: readonly SystemFaqSection[];
  /** Las preguntas nuestras que corresponde mostrar (módulo prendido, etc.), con su texto ya completado. */
  systemItems: readonly SystemFaq[];
  sections: readonly FaqSectionRow[];
  items: readonly FaqItemRow[];
}): FaqSection[] {
  const systemByKey = new Map(input.systemItems.map((item) => [item.key, item]));
  const systemSectionByKey = new Map(input.systemSections.map((section) => [section.key, section]));

  const sectionViews: { view: FaqSection; order: number; id: string }[] = [];
  const knownSystemSections = new Set<string>();
  const maxSectionOrder = Math.max(-1, ...input.sections.map((section) => section.sortOrder));
  const sectionByRowId = new Map<string, FaqSection>();

  for (const row of [...input.sections].sort(byOrder)) {
    if (row.systemKey && !systemSectionByKey.has(row.systemKey)) continue;
    if (row.systemKey) knownSystemSections.add(row.systemKey);
    const view: FaqSection = {
      id: row.id,
      systemKey: row.systemKey,
      name: row.name,
      visible: row.visible,
      entries: [],
    };
    sectionViews.push({ view, order: row.sortOrder, id: row.id });
    sectionByRowId.set(row.id, view);
  }

  // Secciones nuestras sin fila todavía: al final.
  let extra = 0;
  for (const section of input.systemSections) {
    if (knownSystemSections.has(section.key)) continue;
    const view: FaqSection = {
      id: `system:${section.key}`,
      systemKey: section.key,
      name: section.name,
      visible: true,
      entries: [],
    };
    sectionViews.push({ view, order: maxSectionOrder + 1 + extra++, id: view.id });
    sectionByRowId.set(view.id, view);
  }

  const placed = new Set<string>();
  for (const row of [...input.items].sort(byOrder)) {
    const section = sectionByRowId.get(row.faqSectionId);
    if (!section) continue;
    if (row.systemKey) {
      const system = systemByKey.get(row.systemKey);
      if (!system) continue;
      placed.add(row.systemKey);
      section.entries.push({
        id: row.id,
        source: "system",
        systemKey: row.systemKey,
        question: system.question,
        answer: system.answer,
        visible: row.visible,
      });
    } else if (row.question && row.answer) {
      section.entries.push({
        id: row.id,
        source: "local",
        systemKey: null,
        question: row.question,
        answer: row.answer,
        visible: row.visible,
      });
    }
  }

  // Preguntas nuestras sin fila: al final de su sección, visibles.
  for (const system of input.systemItems) {
    if (placed.has(system.key)) continue;
    const section = sectionViews.find((entry) => entry.view.systemKey === system.section)?.view;
    if (!section) continue;
    section.entries.push({
      id: `system:${system.key}`,
      source: "system",
      systemKey: system.key,
      question: system.question,
      answer: system.answer,
      visible: true,
    });
  }

  return sectionViews
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    .map((entry) => entry.view);
}

/** Lo que ve el público: solo secciones y preguntas visibles, y sin secciones vacías. */
export function publicFaq(sections: readonly FaqSection[]): FaqSection[] {
  return sections
    .filter((section) => section.visible)
    .map((section) => ({ ...section, entries: section.entries.filter((entry) => entry.visible) }))
    .filter((section) => section.entries.length > 0);
}

/**
 * Buscador: cada palabra tiene que aparecer (por prefijo o dentro) en la pregunta, la respuesta o el
 * nombre de la sección, ignorando mayúsculas y acentos. `plainAnswer` pasa la respuesta a texto plano.
 */
export function searchFaq(
  sections: readonly FaqSection[],
  query: string,
  plainAnswer: (markdown: string) => string,
): FaqSection[] {
  const words = normalizeText(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...sections];
  return sections
    .map((section) => {
      const sectionText = normalizeText(section.name);
      const entries = section.entries.filter((entry) => {
        const haystack = `${sectionText} ${normalizeText(entry.question)} ${normalizeText(plainAnswer(entry.answer))}`;
        return words.every((word) => haystack.includes(word));
      });
      return { ...section, entries };
    })
    .filter((section) => section.entries.length > 0);
}
