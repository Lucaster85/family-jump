import * as React from "react";
import { ToastProvider } from "../toast";

/**
 * Marco cerrado de la tablet del local (firma del cliente): solo el nombre del negocio, sin menú ni
 * enlaces. Desde acá no se puede navegar al resto del sistema (`docs/14`, sección 2.3).
 */
export function KioskFrame({
  brandName,
  children,
}: {
  brandName: string;
  children: React.ReactNode;
}) {
  return (
    <ToastProvider>
      <div className="flex min-h-dvh flex-col bg-background">
        <header className="border-b border-border px-4 py-3">
          <p className="text-center text-lg font-bold text-brand">{brandName}</p>
        </header>
        <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 px-4 py-6">
          {children}
        </main>
      </div>
    </ToastProvider>
  );
}
