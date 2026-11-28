import Link from "next/link";
import * as React from "react";
import { ToastProvider } from "../toast";

/**
 * Marco de las páginas del cliente: cabecera simple con la marca. El diseño final llega en la etapa 1.
 */
export function CustomerFrame({
  brandName,
  children,
}: {
  brandName: string;
  children: React.ReactNode;
}) {
  return (
    <ToastProvider>
      <div className="flex min-h-dvh flex-col">
        <header className="border-b border-border bg-background">
          <div className="mx-auto flex h-14 w-full max-w-5xl items-center px-4">
            <Link href="/" className="text-lg font-bold text-brand">
              {brandName}
            </Link>
          </div>
        </header>
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-6">{children}</main>
      </div>
    </ToastProvider>
  );
}
