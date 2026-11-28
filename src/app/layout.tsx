import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { BrandStyle } from "./brand-style";
import "./globals.css";

export const metadata: Metadata = {
  title: "Family Jump",
  description: "Plataforma de gestión para locales de camas elásticas",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className="h-full antialiased">
      <body className="min-h-full">
        {/* La marca sale de la configuración y se aplica al servir la página, no al construir. */}
        <Suspense fallback={null}>
          <BrandStyle />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
