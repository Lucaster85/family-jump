import * as React from "react";
import { ToastProvider } from "../toast";

/** Marco de las pantallas de ingreso: una sola columna y un botón principal. */
export function AuthFrame({
  title,
  brandName,
  children,
}: {
  title: string;
  brandName: string;
  children: React.ReactNode;
}) {
  return (
    <ToastProvider>
      <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 px-4 py-8">
        <p className="text-center text-lg font-bold text-brand">{brandName}</p>
        <h1 className="text-center text-2xl font-bold text-foreground">{title}</h1>
        <div className="flex flex-col gap-4">{children}</div>
      </main>
    </ToastProvider>
  );
}
