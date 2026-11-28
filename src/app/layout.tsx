import type { Metadata, Viewport } from "next";
import { DEFAULT_BRAND, themeCss } from "@/ui";
import "./globals.css";

export const metadata: Metadata = {
  title: "Family Jump",
  description: "Plataforma de gestión para locales de camas elásticas",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  // La marca se aplica al servir la página, no al construir. Hasta P7 se usa la de por defecto;
  // desde P7 sale de la configuración del negocio (los colores se validan antes de inyectarse).
  const brandCss = themeCss(DEFAULT_BRAND);
  return (
    <html lang="es" className="h-full antialiased">
      <head>
        <style dangerouslySetInnerHTML={{ __html: brandCss }} />
      </head>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
