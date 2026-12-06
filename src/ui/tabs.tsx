"use client";

import * as React from "react";
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from "./primitives/tabs";

export interface TabItem {
  value: string;
  label: string;
  content: React.ReactNode;
}

/**
 * Pestañas para separar secciones de una ficha. Con `value` y `onValueChange`, la pantalla puede cambiar
 * de pestaña (por ejemplo, el tablero pasa de "Semana" a "Día" al tocar un día).
 */
export function Tabs({
  items,
  defaultValue,
  value,
  onValueChange,
}: {
  items: TabItem[];
  defaultValue?: string;
  value?: string;
  onValueChange?: (value: string) => void;
}) {
  return (
    <TabsRoot
      defaultValue={value === undefined ? (defaultValue ?? items[0]?.value) : undefined}
      value={value}
      onValueChange={onValueChange}
    >
      <TabsList>
        {items.map((item) => (
          <TabsTrigger key={item.value} value={item.value}>
            {item.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {items.map((item) => (
        <TabsContent key={item.value} value={item.value} className="pt-4">
          {item.content}
        </TabsContent>
      ))}
    </TabsRoot>
  );
}
