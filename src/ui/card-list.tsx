"use client";

import * as React from "react";
import { EmptyState, ErrorState, LoadingState } from "./states";
import { Pagination } from "./pagination";

export interface CardListProps<T> {
  items: T[];
  getKey: (item: T) => string;
  renderItem: (item: T) => React.ReactNode;
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  empty: { title: string; description?: string; action?: React.ReactNode };
  page?: number;
  pageCount?: number;
  onPageChange?: (page: number) => void;
}

/** Lista de tarjetas con sus estados de carga, vacío y error y el paginado. Toda lista del sistema la usa. */
export function CardList<T>({
  items,
  getKey,
  renderItem,
  loading,
  error,
  onRetry,
  empty,
  page = 1,
  pageCount = 1,
  onPageChange,
}: CardListProps<T>) {
  if (loading) return <LoadingState />;
  if (error) return <ErrorState onRetry={onRetry} />;
  if (items.length === 0) return <EmptyState {...empty} />;
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-3">
        {items.map((item) => (
          <li key={getKey(item)}>{renderItem(item)}</li>
        ))}
      </ul>
      {onPageChange ? (
        <Pagination page={page} pageCount={pageCount} onPageChange={onPageChange} />
      ) : null}
    </div>
  );
}
