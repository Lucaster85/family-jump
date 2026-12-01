// Parte pura de las preguntas frecuentes (sin base de datos), segura para importar desde la interfaz.
export { searchFaq, publicFaq, mergeFaq, fillTemplate, templateTokens } from "./faq";
export type { FaqSection, FaqEntry } from "./faq";
export { markdownToText } from "./richtext";
