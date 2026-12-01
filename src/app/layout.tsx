import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { getEnv } from "@/core/env";
import { getBusinessName } from "@/modules/_shared/brand";
import { BrandStyle } from "./brand-style";
import "./globals.css";

/**
 * Metadatos base de toda la app. Salen de la instalación (nombre del negocio y su dirección pública), no del
 * código: cada cliente tiene los suyos. Cada página pone su título y su descripción.
 */
export async function generateMetadata(): Promise<Metadata> {
  const name = await getBusinessName();
  // Al construir la imagen no hay variables de la instalación: sin ellas, se omite y se completa al servir.
  let metadataBase: URL | undefined;
  try {
    metadataBase = new URL(getEnv().APP_URL);
  } catch {}
  return { ...(metadataBase ? { metadataBase } : {}), title: name };
}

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
