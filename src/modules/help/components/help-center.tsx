"use client";

import Link from "next/link";
import * as React from "react";
import type { HelpTopic } from "@/content/help";
import { Card, CardText, CardTitle, EmptyState, SearchBar } from "@/ui";
import { groupByCategory, searchHelp } from "../search";

/** Temas de ayuda agrupados por categoría, con buscador (ignora mayúsculas y acentos). Todas las personas ven todo. */
export function HelpCenter({ topics }: { topics: HelpTopic[] }) {
  const [query, setQuery] = React.useState("");
  const results = searchHelp(topics, query);
  const groups = groupByCategory(results);
  return (
    <div className="flex flex-col gap-4">
      <SearchBar value={query} onChange={setQuery} placeholder="Buscar en la ayuda" />
      {groups.length === 0 ? (
        <EmptyState
          title="No encontramos nada"
          description="Probá con otras palabras, por ejemplo «horario» o «PIN»."
        />
      ) : (
        groups.map((group) => (
          <section key={group.category} className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold">{group.category}</h2>
            <ul className="flex flex-col gap-2">
              {group.topics.map((topic) => (
                <li key={topic.id}>
                  <Link href={`/admin/ayuda/${topic.id}`}>
                    <Card>
                      <CardTitle>{topic.title}</CardTitle>
                      <CardText className="text-sm">{topic.category}</CardText>
                    </Card>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
