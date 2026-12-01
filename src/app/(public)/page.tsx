import { headers } from "next/headers";
import { connection } from "next/server";
import { icons } from "@/ui";
import { PageView } from "@/modules/web/components/page-view";
import { getPublishedHome } from "@/modules/web/pages";
import { getPublicSite } from "@/modules/web/public-site";
import { getLocalBusinessJsonLd, homeFallbackMetadata, pageMetadata } from "@/modules/web/seo";
import { PillLink, PublicBanner, SectionBand } from "@/ui";

/** Título, descripción y datos para compartir: los de la página de inicio del gestor, o los del negocio. */
export async function generateMetadata() {
  await connection();
  const home = await getPublishedHome().catch(() => null);
  return home ? pageMetadata(home) : homeFallbackMetadata();
}

// Inicio de la web pública. Hasta que el gestor de contenidos arme la portada editable, muestra
// el nombre del negocio, cómo llegar y los horarios, todo desde la configuración.
export default async function Home() {
  // Se arma en cada pedido con la configuración del negocio, nunca al construir.
  await connection();
  // Si el local armó y publicó su página de inicio en el gestor de contenidos, esa es la portada.
  const site = await getPublicSite();
  const banner = site.homeBanner ? (
    <PublicBanner banner={site.homeBanner} label="Promoción del inicio" />
  ) : null;
  const home = await getPublishedHome().catch(() => null);
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  // Datos estructurados del negocio para los buscadores (el texto va escapado para que no pueda cerrar la etiqueta).
  const jsonLd = await getLocalBusinessJsonLd().catch(() => null);
  const structured = jsonLd ? (
    <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: jsonLd }} />
  ) : null;
  if (home)
    return (
      <>
        {structured}
        {banner}
        <PageView content={home} />
      </>
    );
  const { footer } = site;
  return (
    <>
      {structured}
      {banner}
      <section className="mx-auto flex w-full max-w-5xl flex-col items-start gap-5 px-4 pb-12 pt-10 sm:pt-16">
        <h1 className="text-4xl font-extrabold tracking-tight text-brand sm:text-6xl">
          {site.brandName}
        </h1>
        {footer.note ? (
          <p className="max-w-xl text-lg text-muted-foreground">{footer.note}</p>
        ) : null}
        <div className="flex flex-wrap gap-3">
          {site.bookingUrl ? (
            <PillLink href={site.bookingUrl} className="min-h-14 px-8 text-lg">
              Reservar
            </PillLink>
          ) : null}
          {site.whatsappUrl ? (
            <PillLink href={site.whatsappUrl} tone="secondary" className="min-h-14 px-8 text-lg">
              Escribinos por WhatsApp
            </PillLink>
          ) : null}
        </div>
      </section>

      <SectionBand>
        <div className="grid gap-6 sm:grid-cols-2">
          <section aria-labelledby="home-where" className="flex flex-col gap-2">
            <h2 id="home-where" className="flex items-center gap-2 text-2xl font-extrabold">
              <icons.MapPin className="size-6" aria-hidden />
              Dónde estamos
            </h2>
            <p className="text-lg">{footer.address || "Escribinos para coordinar tu visita."}</p>
            {footer.directionsUrl ? (
              <PillLink href={footer.directionsUrl} tone="light" className="self-start">
                Cómo llegar
              </PillLink>
            ) : null}
          </section>
          <section aria-labelledby="home-hours" className="flex flex-col gap-2">
            <h2 id="home-hours" className="flex items-center gap-2 text-2xl font-extrabold">
              <icons.Clock className="size-6" aria-hidden />
              Horarios
            </h2>
            {footer.hours.length > 0 ? (
              <ul className="flex flex-col gap-1 text-lg">
                {footer.hours.map((line) => (
                  <li key={line.days}>
                    <span className="font-bold">{line.days}:</span> {line.hours}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-lg">Consultanos los horarios.</p>
            )}
          </section>
        </div>
      </SectionBand>
    </>
  );
}
