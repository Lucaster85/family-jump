"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight } from "./icons";
import { Button } from "./primitives/button";

/** Paginado de las listas: anterior, "página X de Y" y siguiente. No se muestra con una sola página. */
export function Pagination({
  page,
  pageCount,
  onPageChange,
}: {
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
}) {
  if (pageCount <= 1) return null;
  return (
    <nav aria-label="Paginado" className="flex items-center justify-between gap-3 pt-2">
      <Button
        variant="outline"
        size="icon"
        aria-label="Página anterior"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
      >
        <ChevronLeft className="size-5" aria-hidden="true" />
      </Button>
      <span className="text-base text-muted-foreground">
        Página {page} de {pageCount}
      </span>
      <Button
        variant="outline"
        size="icon"
        aria-label="Página siguiente"
        disabled={page >= pageCount}
        onClick={() => onPageChange(page + 1)}
      >
        <ChevronRight className="size-5" aria-hidden="true" />
      </Button>
    </nav>
  );
}
