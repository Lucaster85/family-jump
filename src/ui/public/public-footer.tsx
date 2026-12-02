import * as React from "react";
import * as icons from "../icons";
import { PillLink } from "./pill-link";

export interface PublicFooterData {
  brandName: string;
  note: string;
  address: string;
  directionsUrl: string | null;
  phone: string;
  email: string;
  /** Enlace de WhatsApp con el número del negocio, haya o no botón flotante. */
  whatsappUrl: string | null;
  hours: { days: string; hours: string }[];
  social: { label: string; href: string }[];
  /** Enlaces del menú del pie (los carga el local). */
  links: { label: string; href: string }[];
  /** Botones en píldora (reservar, preguntas frecuentes…). */
  buttons: { label: string; href: string }[];
  /** Términos y privacidad, si están publicados. */
  legal?: { label: string; href: string }[];
}

/** Pie de color sólido con cuatro bloques: quiénes somos, dónde estamos, horarios y botones. */
export function PublicFooter({ data }: { data: PublicFooterData }) {
  return (
    <footer id="contacto" className="bg-brand text-brand-foreground">
      <div className="mx-auto grid w-full max-w-5xl gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
        <section aria-labelledby="footer-about" className="flex flex-col gap-2">
          <h2 id="footer-about" className="text-lg font-extrabold">
            {data.brandName}
          </h2>
          {data.note ? <p className="text-base">{data.note}</p> : null}
          {data.social.length > 0 ? (
            <ul className="flex flex-wrap gap-x-4 gap-y-1">
              {data.social.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        <section aria-labelledby="footer-where" className="flex flex-col gap-2">
          <h2 id="footer-where" className="text-lg font-extrabold">
            Dónde estamos
          </h2>
          {data.address ? (
            <p className="flex items-start gap-2 text-base">
              <icons.MapPin className="mt-1 size-4 shrink-0" aria-hidden />
              <span>{data.address}</span>
            </p>
          ) : null}
          {data.directionsUrl ? (
            <a
              href={data.directionsUrl}
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
            >
              Cómo llegar
            </a>
          ) : null}
          {data.phone ? (
            <a
              href={`tel:${data.phone.replace(/[^\d+]/g, "")}`}
              className="inline-flex min-h-11 items-center gap-2 text-base font-semibold"
            >
              <icons.Phone className="size-4" aria-hidden />
              {data.phone}
            </a>
          ) : null}
          {data.email ? (
            <a
              href={`mailto:${data.email}`}
              className="inline-flex min-h-11 items-center gap-2 text-base font-semibold break-all"
            >
              <icons.Mail className="size-4 shrink-0" aria-hidden />
              {data.email}
            </a>
          ) : null}
        </section>

        <section aria-labelledby="footer-hours" className="flex flex-col gap-2">
          <h2 id="footer-hours" className="text-lg font-extrabold">
            Horarios
          </h2>
          {data.hours.length > 0 ? (
            <ul className="flex flex-col gap-1 text-base">
              {data.hours.map((line) => (
                <li key={line.days}>
                  <span className="font-semibold">{line.days}:</span> {line.hours}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-base">Consultanos los horarios.</p>
          )}
        </section>

        {data.buttons.length > 0 || data.links.length > 0 ? (
          <section aria-label="Accesos" className="flex flex-col items-start gap-3">
            {data.links.length > 0 ? (
              <nav aria-label="Enlaces del pie">
                <ul className="flex flex-col">
                  {data.links.map((link) => (
                    <li key={`${link.label}-${link.href}`}>
                      <a
                        href={link.href}
                        className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
                      >
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            ) : null}
            {data.buttons.map((button) => (
              <PillLink key={button.href} href={button.href} tone="light">
                {button.label}
              </PillLink>
            ))}
          </section>
        ) : null}
      </div>
      {data.legal && data.legal.length > 0 ? (
        <nav aria-label="Textos legales" className="border-t border-white/20">
          <ul className="mx-auto flex w-full max-w-5xl flex-wrap gap-x-6 px-4 py-3 text-sm">
            {data.legal.map((link) => (
              <li key={link.href}>
                <a href={link.href} className="inline-flex min-h-11 items-center underline underline-offset-4">
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
    </footer>
  );
}
