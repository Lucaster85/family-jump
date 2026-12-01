import * as React from "react";
import { ToastProvider } from "../toast";
import { PublicFooter, type PublicFooterData } from "../public/public-footer";
import { PublicHeader, type PublicNavItem } from "../public/public-header";
import { WhatsAppButton } from "../public/whatsapp-button";

export interface PublicFrameData {
  brandName: string;
  logoUrl: string | null;
  menu: PublicNavItem[];
  /** Si no hay dirección de reserva, el botón no se muestra en ningún lado. */
  bookingUrl: string | null;
  /** Dirección de WhatsApp para el botón flotante (`null`: no se muestra). */
  whatsappUrl: string | null;
  footer: PublicFooterData;
}

/** Marco de la web pública y de las páginas del cliente: cabecera, contenido, pie y WhatsApp flotante. */
export function PublicFrame({
  data,
  children,
}: {
  data: PublicFrameData;
  children: React.ReactNode;
}) {
  return (
    <ToastProvider>
      <div className="flex min-h-dvh flex-col">
        <PublicHeader
          brandName={data.brandName}
          logoUrl={data.logoUrl}
          menu={data.menu}
          bookingUrl={data.bookingUrl}
        />
        <main className="flex w-full flex-1 flex-col">{children}</main>
        <PublicFooter data={data.footer} />
        {data.whatsappUrl ? <WhatsAppButton href={data.whatsappUrl} /> : null}
      </div>
    </ToastProvider>
  );
}
