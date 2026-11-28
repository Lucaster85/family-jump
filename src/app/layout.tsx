import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Family Jump",
  description: "Plataforma de gestión para locales de camas elásticas",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
