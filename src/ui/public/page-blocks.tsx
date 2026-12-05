import * as React from "react";
import { embedUrl, type MediaItemView } from "@/core/web/media-view";
import type { FaqSection } from "@/core/web/faq-view";
import type { Block } from "@/core/web/blocks";
import type {
  CatalogBlockView,
  ProductCardView,
  PromotionCardView,
  PublicImage,
} from "@/core/catalog/web-view";
import { safeLink } from "@/core/web/links-rich";
import { RichText } from "../rich-text";
import { FaqBrowser } from "./faq-browser";
import { PillLink } from "./pill-link";
import type { PublicFooterData } from "./public-footer";
import { SectionBand } from "./section-band";

export type MediaMap = Record<string, MediaItemView>;

/** Lo que algunos bloques necesitan de afuera de la página: datos del negocio, preguntas y el formulario. */
export interface PageContext {
  /** Dirección del botón de reserva (configuración del negocio). Sin ella, el bloque de reserva no se muestra. */
  bookingUrl: string | null;
  whatsappUrl: string | null;
  /** Datos de contacto, horarios y redes del negocio (los mismos del pie). */
  contact: PublicFooterData;
  /** Secciones de preguntas frecuentes visibles al público. */
  faq: FaqSection[];
  /** El formulario de consulta ya armado, o `null` si no está habilitado. */
  inquiryForm: React.ReactNode | null;
  /** Lo que muestran los bloques del catálogo, por identificador de bloque (solo datos públicos). */
  catalog?: Record<string, CatalogBlockView>;
}

const text = (value: unknown) => (typeof value === "string" ? value : "");

/** Foto con todos sus tamaños, para que el celular baje la más chica. */
function Picture({
  media,
  className,
  sizes,
  eager,
}: {
  media: MediaItemView;
  className?: string;
  sizes: string;
  eager?: boolean;
}) {
  if (!media.fullUrl) return null;
  const srcSet = media.sources.map((source) => `${source.url} ${source.width}w`).join(", ");
  // Los medios viven en un origen público aparte (R2): no pasan por el optimizador de imágenes.
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={media.fullUrl}
      srcSet={srcSet || undefined}
      sizes={sizes}
      alt={media.altText}
      width={media.width ?? undefined}
      height={media.height ?? undefined}
      loading={eager ? "eager" : "lazy"}
      className={className}
    />
  );
}

function VideoEmbed({ media }: { media: MediaItemView }) {
  if (!media.provider || !media.externalId) return null;
  return (
    <div className="aspect-video w-full overflow-hidden rounded-ui bg-black">
      <iframe
        src={embedUrl(media.provider, media.externalId)}
        title={media.altText || "Video"}
        loading="lazy"
        allow="fullscreen; picture-in-picture"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        sandbox="allow-scripts allow-same-origin allow-presentation"
        className="size-full border-0"
      />
    </div>
  );
}

function HeroBlock({ data, media }: { data: Block["data"]; media: MediaMap }) {
  const item = typeof data.mediaId === "string" ? media[data.mediaId] : undefined;
  const image = item?.kind === "image" ? item : undefined;
  const video = item?.kind === "video_embed" ? item : undefined;
  const target = safeLink(text(data.buttonTarget));
  return (
    <section className="relative isolate w-full overflow-hidden bg-brand text-brand-foreground">
      {image ? (
        <>
          <Picture
            media={image}
            sizes="100vw"
            eager
            className="absolute inset-0 -z-10 size-full object-cover"
          />
          <div aria-hidden className="absolute inset-0 -z-10 bg-black/45" />
        </>
      ) : null}
      <div className="mx-auto flex w-full max-w-5xl flex-col items-start gap-4 px-4 py-14 sm:py-24">
        <h1 className="text-4xl font-extrabold tracking-tight text-balance sm:text-6xl">
          {text(data.title)}
        </h1>
        {text(data.subtitle) ? (
          <p className="max-w-2xl text-lg sm:text-xl">{text(data.subtitle)}</p>
        ) : null}
        {text(data.buttonText) && target ? (
          <PillLink href={target} tone="light" className="min-h-14 px-8 text-lg">
            {text(data.buttonText)}
          </PillLink>
        ) : null}
        {video ? (
          <div className="mt-4 w-full max-w-3xl">
            <VideoEmbed media={video} />
          </div>
        ) : null}
      </div>
    </section>
  );
}

function TextBlock({ data }: { data: Block["data"] }) {
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-3 px-4 py-8">
      {text(data.heading) ? (
        <h2 className="text-2xl font-extrabold text-brand sm:text-3xl">{text(data.heading)}</h2>
      ) : null}
      <RichText>{text(data.body)}</RichText>
    </section>
  );
}

function ImageBlock({ data, media }: { data: Block["data"]; media: MediaMap }) {
  const item = typeof data.mediaId === "string" ? media[data.mediaId] : undefined;
  if (!item || item.kind !== "image") return null;
  const target = safeLink(text(data.linkTarget));
  const picture = (
    <Picture
      media={item}
      sizes="(min-width: 1024px) 960px, 100vw"
      className="h-auto w-full rounded-ui object-cover"
    />
  );
  return (
    <figure className="mx-auto flex w-full max-w-5xl flex-col gap-2 px-4 py-6">
      {target ? <a href={target}>{picture}</a> : picture}
      {text(data.caption) ? (
        <figcaption className="text-center text-sm text-muted-foreground">
          {text(data.caption)}
        </figcaption>
      ) : null}
    </figure>
  );
}


function Heading({ children }: { children: string }) {
  return children ? (
    <h2 className="text-2xl font-extrabold text-brand sm:text-3xl">{children}</h2>
  ) : null;
}

const list = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value) ? (value as Record<string, unknown>[]) : [];

const mediaOf = (media: MediaMap, id: unknown) =>
  typeof id === "string" && media[id]?.kind === "image" ? media[id] : undefined;

function CardsBlock({ data, media }: { data: Block["data"]; media: MediaMap }) {
  const items = list(data.items).filter((item) => text(item.title));
  if (items.length === 0) return null;
  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-8">
      <Heading>{text(data.heading)}</Heading>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((item, index) => {
          const picture = mediaOf(media, item.mediaId);
          const target = safeLink(text(item.linkTarget));
          const body = (
            <>
              {picture ? (
                <Picture
                  media={picture}
                  sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
                  className="aspect-[4/3] w-full object-cover"
                />
              ) : null}
              <div className="flex flex-col gap-1 p-4">
                <h3 className="text-xl font-extrabold text-brand">{text(item.title)}</h3>
                {text(item.text) ? (
                  <p className="text-base text-muted-foreground">{text(item.text)}</p>
                ) : null}
              </div>
            </>
          );
          const classes =
            "flex h-full flex-col overflow-hidden rounded-ui border border-border bg-background shadow-sm";
          return (
            <li key={index}>
              {target ? (
                <a href={target} className={`${classes} hover:shadow-md`}>
                  {body}
                </a>
              ) : (
                <div className={classes}>{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function AttractionsBlock({ data, media }: { data: Block["data"]; media: MediaMap }) {
  const items = list(data.items).filter((item) => text(item.name));
  if (items.length === 0) return null;
  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-8">
      <Heading>{text(data.heading)}</Heading>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {items.map((item, index) => {
          const picture = mediaOf(media, item.mediaId);
          return (
            <li key={index} className="flex flex-col gap-2">
              {picture ? (
                <Picture
                  media={picture}
                  sizes="(min-width: 768px) 25vw, 50vw"
                  className="aspect-square w-full rounded-ui object-cover"
                />
              ) : (
                <div aria-hidden className="aspect-square w-full rounded-ui bg-muted" />
              )}
              <h3 className="text-lg font-extrabold leading-tight">{text(item.name)}</h3>
              {text(item.description) ? (
                <p className="text-sm text-muted-foreground">{text(item.description)}</p>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function GalleryBlock({ data, media }: { data: Block["data"]; media: MediaMap }) {
  const pictures = (Array.isArray(data.mediaIds) ? data.mediaIds : [])
    .map((id) => mediaOf(media, id))
    .filter((item): item is MediaItemView => item !== undefined);
  if (pictures.length === 0) return null;
  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-8">
      <Heading>{text(data.heading)}</Heading>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {pictures.map((picture) => (
          <li key={picture.id}>
            <Picture
              media={picture}
              sizes="(min-width: 768px) 33vw, 50vw"
              className="aspect-[4/3] w-full rounded-ui object-cover"
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function EventsBlock({ data, media }: { data: Block["data"]; media: MediaMap }) {
  const picture = mediaOf(media, data.mediaId);
  const target = safeLink(text(data.buttonTarget));
  return (
    <section className="mx-auto grid w-full max-w-5xl items-center gap-6 px-4 py-8 md:grid-cols-2">
      {picture ? (
        <Picture
          media={picture}
          sizes="(min-width: 768px) 50vw, 100vw"
          className="aspect-[4/3] w-full rounded-ui object-cover"
        />
      ) : null}
      <div className={`flex flex-col items-start gap-3 ${picture ? "" : "md:col-span-2"}`}>
        <h2 className="text-3xl font-extrabold text-brand">{text(data.title)}</h2>
        {text(data.body) ? <RichText>{text(data.body)}</RichText> : null}
        {text(data.buttonText) && target ? (
          <PillLink href={target}>{text(data.buttonText)}</PillLink>
        ) : null}
      </div>
    </section>
  );
}

function FaqBlock({ data, context }: { data: Block["data"]; context?: PageContext }) {
  const ref = text(data.sectionRef);
  const section = context?.faq.find(
    (entry) => entry.id === ref || (entry.systemKey !== null && `system:${entry.systemKey}` === ref),
  );
  if (!section) return null;
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-8">
      <Heading>{text(data.heading)}</Heading>
      <FaqBrowser sections={[section]} searchable={false} showSectionNames={false} />
    </section>
  );
}

function ContactBlock({ data, context }: { data: Block["data"]; context?: PageContext }) {
  if (!context) return null;
  const { contact, whatsappUrl } = context;
  const hasAnything =
    contact.address || contact.phone || contact.email || whatsappUrl || contact.hours.length > 0;
  if (!hasAnything) return null;
  const linkClass = "inline-flex min-h-11 items-center font-semibold text-brand underline";
  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-8">
      <Heading>{text(data.heading)}</Heading>
      <div className="grid gap-6 md:grid-cols-2">
        <div className="flex flex-col items-start gap-1 text-lg">
          {contact.address ? <p>{contact.address}</p> : null}
          {contact.directionsUrl ? (
            <a href={contact.directionsUrl} rel="noopener noreferrer" className={linkClass}>
              Cómo llegar
            </a>
          ) : null}
          {contact.phone ? (
            <a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`} className={linkClass}>
              {contact.phone}
            </a>
          ) : null}
          {whatsappUrl ? (
            <a href={whatsappUrl} rel="noopener noreferrer" className={linkClass}>
              Escribinos por WhatsApp
            </a>
          ) : null}
          {contact.email ? (
            <a href={`mailto:${contact.email}`} className={`${linkClass} break-all`}>
              {contact.email}
            </a>
          ) : null}
          {data.showSocial && contact.social.length > 0 ? (
            <ul className="flex flex-wrap gap-x-4">
              {contact.social.map((link) => (
                <li key={link.href}>
                  <a href={link.href} rel="noopener noreferrer" className={linkClass}>
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        {data.showHours && contact.hours.length > 0 ? (
          <div className="flex flex-col gap-1">
            <h3 className="text-xl font-extrabold">Horarios</h3>
            <ul className="flex flex-col gap-1 text-lg">
              {contact.hours.map((line) => (
                <li key={line.days}>
                  <span className="font-semibold">{line.days}:</span> {line.hours}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function BookingBlock({ data, context }: { data: Block["data"]; context?: PageContext }) {
  // Sin dirección de reserva configurada, no hay botón: nunca un botón muerto.
  if (!context?.bookingUrl) return null;
  return (
    <SectionBand>
      <div className="flex flex-col items-start gap-3">
        {text(data.heading) ? (
          <h2 className="text-3xl font-extrabold">{text(data.heading)}</h2>
        ) : null}
        {text(data.text) ? <p className="max-w-2xl text-lg">{text(data.text)}</p> : null}
        <PillLink href={context.bookingUrl} tone="light" className="min-h-14 px-8 text-lg">
          {text(data.buttonText) || "Reservar"}
        </PillLink>
      </div>
    </SectionBand>
  );
}

function InquiryBlock({ data, context }: { data: Block["data"]; context?: PageContext }) {
  if (!context) return null;
  const fallback = [
    context.contact.phone ? { label: context.contact.phone, href: `tel:${context.contact.phone.replace(/[^\d+]/g, "")}` } : null,
    context.whatsappUrl ? { label: "Escribinos por WhatsApp", href: context.whatsappUrl } : null,
  ].filter((entry): entry is { label: string; href: string } => entry !== null);
  // Sin el formulario habilitado se ofrecen el teléfono y WhatsApp; sin ninguno de los dos, no hay nada que mostrar.
  if (!context.inquiryForm && fallback.length === 0) return null;
  return (
    <section className="mx-auto flex w-full max-w-xl flex-col gap-3 px-4 py-8">
      <Heading>{text(data.heading)}</Heading>
      {text(data.intro) ? <p className="text-lg text-muted-foreground">{text(data.intro)}</p> : null}
      {context.inquiryForm ?? (
        <ul className="flex flex-col items-start gap-1">
          {fallback.map((entry) => (
            <li key={entry.href}>
              <a href={entry.href} className="inline-flex min-h-11 items-center text-lg font-semibold text-brand underline">
                {entry.label}
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function CardImage({ image }: { image: PublicImage | null }) {
  if (!image?.fullUrl) return null;
  const srcSet = image.sources.map((source) => `${source.url} ${source.width}w`).join(", ");
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={image.fullUrl}
      srcSet={srcSet || undefined}
      sizes="(min-width: 768px) 33vw, 100vw"
      alt={image.altText}
      width={image.width ?? undefined}
      height={image.height ?? undefined}
      loading="lazy"
      className="aspect-[4/3] w-full rounded-t-2xl object-cover"
    />
  );
}

function BlockButton({ data }: { data: Block["data"] }) {
  const target = safeLink(text(data.buttonTarget));
  return text(data.buttonText) && target ? (
    <div>
      <PillLink href={target}>{text(data.buttonText)}</PillLink>
    </div>
  ) : null;
}

function ProductCard({ card }: { card: ProductCardView }) {
  return (
    <li className="flex flex-col overflow-hidden rounded-2xl border border-border bg-background">
      <CardImage image={card.image} />
      <div className="flex flex-col gap-2 p-4">
        <h3 className="text-xl font-extrabold">{card.name}</h3>
        {card.shortDescription ? <p className="text-base">{card.shortDescription}</p> : null}
        {card.priceText ? <p className="text-2xl font-extrabold text-brand">{card.priceText}</p> : null}
        {card.detail?.map((group) => (
          <div key={group.modality ?? "-"} className="flex flex-col gap-1">
            {group.modality ? <p className="font-semibold">{group.modality}</p> : null}
            <ul className="flex flex-col gap-1">
              {group.rows.map((row) => (
                <li key={`${row.label}-${row.price}`} className="flex justify-between gap-3 text-base">
                  <span>{row.label}</span>
                  <span className="font-bold">{row.price}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {card.otherText ? <p className="text-base text-muted-foreground">{card.otherText}</p> : null}
      </div>
    </li>
  );
}

function ProductsBlock({ block, context }: { block: Block; context?: PageContext }) {
  const view = context?.catalog?.[block.id];
  if (!view || view.kind !== "products" || view.cards.length === 0) return null;
  return (
    <section className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-8">
      <Heading>{text(block.data.heading)}</Heading>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {view.cards.map((card, index) => (
          <ProductCard key={`${card.name}-${index}`} card={card} />
        ))}
      </ul>
      <p className="text-sm text-muted-foreground">Precios finales con IVA incluido.</p>
      <BlockButton data={block.data} />
    </section>
  );
}

function PromotionCard({ card }: { card: PromotionCardView }) {
  return (
    <li className="flex flex-col overflow-hidden rounded-2xl border border-border bg-background">
      <CardImage image={card.image} />
      <div className="flex flex-col gap-2 p-4">
        <p className="text-3xl font-extrabold text-brand">{card.label}</p>
        <h3 className="text-xl font-extrabold">{card.name}</h3>
        {card.description ? <p className="text-base">{card.description}</p> : null}
        <p className="text-base text-muted-foreground">{card.windowText}</p>
      </div>
    </li>
  );
}

function PromotionsBlock({ block, context }: { block: Block; context?: PageContext }) {
  const view = context?.catalog?.[block.id];
  // Sin ninguna promoción activa para la web, el bloque no se muestra.
  if (!view || view.kind !== "promotions" || view.cards.length === 0) return null;
  return (
    <section className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-8">
      <Heading>{text(block.data.heading)}</Heading>
      {text(block.data.intro) ? (
        <p className="text-lg text-muted-foreground">{text(block.data.intro)}</p>
      ) : null}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {view.cards.map((card, index) => (
          <PromotionCard key={`${card.name}-${index}`} card={card} />
        ))}
      </ul>
      <BlockButton data={block.data} />
    </section>
  );
}

/**
 * Dibuja los bloques de una página de la web. Recibe bloques ya validados y migrados, y los medios que usan
 * (resueltos en el servidor). Un bloque con un medio que ya no existe se omite sin romper la página.
 */
export function PageBlocks({
  blocks,
  media,
  context,
}: {
  blocks: readonly Block[];
  media: MediaMap;
  context?: PageContext;
}) {
  return (
    <>
      {blocks.map((block) => {
        switch (block.type) {
          case "hero":
            return <HeroBlock key={block.id} data={block.data} media={media} />;
          case "text":
            return <TextBlock key={block.id} data={block.data} />;
          case "image":
            return <ImageBlock key={block.id} data={block.data} media={media} />;
          case "cards":
            return <CardsBlock key={block.id} data={block.data} media={media} />;
          case "attractions":
            return <AttractionsBlock key={block.id} data={block.data} media={media} />;
          case "gallery":
            return <GalleryBlock key={block.id} data={block.data} media={media} />;
          case "events":
            return <EventsBlock key={block.id} data={block.data} media={media} />;
          case "faq":
            return <FaqBlock key={block.id} data={block.data} context={context} />;
          case "contact":
            return <ContactBlock key={block.id} data={block.data} context={context} />;
          case "booking":
            return <BookingBlock key={block.id} data={block.data} context={context} />;
          case "inquiry":
            return <InquiryBlock key={block.id} data={block.data} context={context} />;
          case "products":
            return <ProductsBlock key={block.id} block={block} context={context} />;
          case "promotions":
            return <PromotionsBlock key={block.id} block={block} context={context} />;
          default:
            return null;
        }
      })}
    </>
  );
}
