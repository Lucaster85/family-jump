import * as icons from "../icons";

/** Botón flotante de WhatsApp, abajo a la derecha de todas las páginas de la web. */
export function WhatsAppButton({ href }: { href: string }) {
  return (
    <a
      href={href}
      rel="noopener noreferrer"
      aria-label="Escribinos por WhatsApp"
      className="fixed bottom-4 right-4 z-30 flex size-14 items-center justify-center rounded-full bg-[#15803d] text-white shadow-lg hover:opacity-90"
    >
      <icons.MessageCircle className="size-7" aria-hidden />
    </a>
  );
}
