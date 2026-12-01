"use client";

import * as React from "react";
import { markdownToText, searchFaq, type FaqSection } from "@/core/web/faq-view";
import { EmptyState } from "../states";
import { RichText } from "../rich-text";
import { SearchBar } from "../search-bar";

/**
 * Preguntas frecuentes de la web: buscador (ignora mayúsculas y acentos) y secciones con preguntas
 * que se abren y se cierran. Pensado para el celular. Lo usan la página de ayuda pública y, más
 * adelante, el bloque de preguntas del gestor de contenidos.
 */
export function FaqBrowser({
  sections,
  searchable = true,
  showSectionNames = true,
}: {
  sections: FaqSection[];
  /** Sin buscador (por ejemplo, cuando es una sola sección dentro de otra página). */
  searchable?: boolean;
  showSectionNames?: boolean;
}) {
  const [query, setQuery] = React.useState("");
  const results = searchFaq(sections, query, markdownToText);
  const searching = query.trim().length > 0;

  return (
    <div className="flex flex-col gap-6">
      {searchable ? (
        <SearchBar value={query} onChange={setQuery} placeholder="Buscar en las preguntas" />
      ) : null}
      {results.length === 0 ? (
        <EmptyState
          title="No encontramos nada"
          description="Probá con otras palabras, por ejemplo «reservar» o «pagar»."
        />
      ) : (
        results.map((section) => (
          <section key={section.id} aria-labelledby={`faq-${section.id}`} className="flex flex-col gap-2">
            <h2
              id={`faq-${section.id}`}
              className={showSectionNames ? "text-2xl font-extrabold text-brand" : "sr-only"}
            >
              {section.name}
            </h2>
            <ul className="flex flex-col gap-2">
              {section.entries.map((entry) => (
                <li key={entry.id}>
                  <details
                    className="group rounded-ui border border-border bg-background"
                    open={searching ? true : undefined}
                  >
                    <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-lg font-semibold [&::-webkit-details-marker]:hidden">
                      {entry.question}
                      <span aria-hidden className="text-2xl text-brand group-open:rotate-45">
                        +
                      </span>
                    </summary>
                    <div className="px-4 pb-4">
                      <RichText>{entry.answer}</RichText>
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
