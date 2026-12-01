import type { Metadata } from "next";
import { cache } from "react";
import { getDb } from "@/core/db/client";
import { getEnv } from "@/core/env";
import { getSetting } from "@/core/settings";
import {
  cachedContent,
  derivePageSeo,
  jsonLdScript,
  localBusinessJsonLd,
  socialLink,
  truncateText,
  SEO_DESCRIPTION_MAX,
} from "@/core/web";
import { publicMediaUrl } from "@/modules/_shared/brand";
import { loadPrimaryLocation } from "./location";
import type { PageContent } from "./pages";

/** Dirección pública de la web (la de esta instalación), sin barra al final. */
export function siteOrigin(): string {
  return getEnv().APP_URL.replace(/\/$/, "");
}

/** Dirección absoluta de una ruta de la web. */
export function absoluteUrl(path: string): string {
  return `${siteOrigin()}${path === "/" ? "" : path}` || siteOrigin();
}

/** Metadatos de una página del gestor: título, descripción, dirección canónica y cómo se ve al compartirla. */
export async function pageMetadata(content: PageContent): Promise<Metadata> {
  const [identity, web] = await Promise.all([
    getSetting("business.identity"),
    getSetting("business.web"),
  ]);
  const { title, description } = derivePageSeo({
    page: content.page,
    blocks: content.blocks,
    business: { name: identity.name, footerNote: web.footerNote },
  });
  const path = content.page.isHome ? "/" : `/${content.page.slug}`;
  const image = content.seoImage?.fullUrl
    ? [
        {
          url: content.seoImage.fullUrl,
          width: content.seoImage.width ?? undefined,
          height: content.seoImage.height ?? undefined,
          alt: content.seoImage.altText || title,
        },
      ]
    : undefined;
  return {
    title: { absolute: title },
    ...(description ? { description } : {}),
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName: identity.name,
      locale: "es_AR",
      title,
      ...(description ? { description } : {}),
      url: path,
      ...(image ? { images: image } : {}),
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title,
      ...(description ? { description } : {}),
      ...(image ? { images: image.map((entry) => entry.url) } : {}),
    },
  };
}

/** Metadatos de la portada provisoria (sin página del gestor): el nombre del negocio y su nota. */
export async function homeFallbackMetadata(): Promise<Metadata> {
  const [identity, web] = await Promise.all([
    getSetting("business.identity"),
    getSetting("business.web"),
  ]);
  const description = truncateText(web.footerNote, SEO_DESCRIPTION_MAX);
  return {
    title: { absolute: identity.name },
    ...(description ? { description } : {}),
    alternates: { canonical: "/" },
    openGraph: {
      type: "website",
      siteName: identity.name,
      locale: "es_AR",
      title: identity.name,
      url: "/",
    },
  };
}

/**
 * Datos estructurados `LocalBusiness` del negocio, ya serializados para ponerlos en la página de inicio.
 * Solo llevan lo que está cargado. Se guardan unos segundos en la caché (y se vacían al editar los datos).
 */
export const getLocalBusinessJsonLd = cache(async (): Promise<string> => {
  return cachedContent("jsonld", async () => {
    const db = getDb();
    const [identity, brand, contact, social, primary] = await Promise.all([
      getSetting("business.identity"),
      getSetting("business.brand"),
      getSetting("business.contact"),
      getSetting("business.social"),
      loadPrimaryLocation(db),
    ]);
    const sameAs = [
      socialLink("instagram", social.instagram),
      socialLink("facebook", social.facebook),
      socialLink("tiktok", social.tiktok),
    ].filter((href): href is string => href !== null);
    const data = localBusinessJsonLd({
      name: identity.name,
      url: siteOrigin(),
      logoUrl: publicMediaUrl(brand.logoKey),
      phone: contact.phone || primary?.phone || "",
      email: contact.email,
      address: contact.address || primary?.address || "",
      hours: primary?.ranges ?? [],
      sameAs,
    });
    return { value: jsonLdScript(data) };
  });
});
