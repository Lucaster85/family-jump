"use client";

import * as React from "react";
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from "./primitives/tabs";

export interface TabItem {
  value: string;
  label: string;
  content: React.ReactNode;
}

/** Pestañas para separar secciones de una ficha. */
export function Tabs({ items, defaultValue }: { items: TabItem[]; defaultValue?: string }) {
  return (
    <TabsRoot defaultValue={defaultValue ?? items[0]?.value}>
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
