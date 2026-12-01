import { and, asc, eq, isNull } from "drizzle-orm";
import { cache } from "react";
import { getDb } from "@/core/db/client";
import { businessHours, locations } from "@/core/db/schema";
import { summarizeWeek } from "@/core/hours";
import { enabledModules } from "@/core/modules";
import { getSetting } from "@/core/settings";
import { directionsLink, safeLink, socialLink, whatsappLink } from "@/core/web";
import { publicMediaUrl } from "@/modules/_shared/brand";
import { loadNavigation } from "@/core/web/navigation-store";
import { getActiveBanners } from "./banners";
import type { PublicFrameData } from "@/ui";

/** Menú de cabecera. Fijo por ahora; el gestor de contenidos lo vuelve editable. */
function menuFor(cms: boolean) {
  return [
    { label: "Inicio", href: "/" },
    ...(cms ? [{ label: "Preguntas frecuentes", href: "/preguntas-frecuentes" }] : []),
    { label: "Contacto", href: "/#contacto" },
  ];
}

/**
 * Todo lo que necesita el marco de la web pública, armado desde la configuración del negocio y
 * los horarios de la sede. Si la base no responde, la página igual se ve con los datos por defecto.
 * Se arma una sola vez por pedido (el marco y la página lo piden los dos).
 */
export const getPublicSite = cache(async (): Promise<PublicFrameData> => {
  const fallback: PublicFrameData = {
    brandName: "Family Jump",
    logoUrl: null,
    menu: menuFor(false),
    banner: null,
    homeBanner: null,
    bookingUrl: null,
    whatsappUrl: null,
    footer: {
      brandName: "Family Jump",
      note: "",
      address: "",
      directionsUrl: null,
      phone: "",
      email: "",
      whatsappUrl: null,
      hours: [],
      social: [],
      links: [],
      buttons: [],
    },
  };

  try {
    const [identity, brand, contact, social, web, modules] = await Promise.all([
      getSetting("business.identity"),
      getSetting("business.brand"),
      getSetting("business.contact"),
      getSetting("business.social"),
      getSetting("business.web"),
      enabledModules(),
    ]);
    const cms = modules.includes("cms");
    const banners = await getActiveBanners(getDb());
    // El menú que armó el local (si lo armó); si no, el automático. Con el módulo de la web apagado no hay menú propio.
    const headerMenu = cms ? await loadNavigation(getDb(), "header") : null;
    const footerLinks = cms ? ((await loadNavigation(getDb(), "footer")) ?? []) : [];

    // Se muestra la primera sede activa (por nombre). Con varias sedes, el diseño se define con el cliente.
    const db = getDb();
    const [location] = await db
      .select({ id: locations.id, address: locations.address, phone: locations.phone })
      .from(locations)
      .where(and(eq(locations.isActive, true), isNull(locations.archivedAt)))
      .orderBy(asc(locations.name))
      .limit(1);
    const ranges = location
      ? await db
          .select({
            weekday: businessHours.weekday,
            opensAt: businessHours.opensAt,
            closesAt: businessHours.closesAt,
          })
          .from(businessHours)
          .where(eq(businessHours.locationId, location.id))
      : [];

    const address = contact.address || location?.address || "";
    const bookingUrl = safeLink(web.bookingUrl);
    const whatsapp = whatsappLink(contact.whatsapp);
    const socials = [
      { label: "Instagram", href: socialLink("instagram", social.instagram) },
      { label: "Facebook", href: socialLink("facebook", social.facebook) },
      { label: "TikTok", href: socialLink("tiktok", social.tiktok) },
    ].filter((entry): entry is { label: string; href: string } => entry.href !== null);

    return {
      brandName: identity.name,
      logoUrl: publicMediaUrl(brand.logoKey),
      menu: headerMenu ?? menuFor(cms),
      banner: banners.siteTop,
      homeBanner: banners.homeTop,
      bookingUrl,
      whatsappUrl: web.whatsappFloating ? whatsapp : null,
      footer: {
        brandName: identity.name,
        note: web.footerNote,
        address,
        directionsUrl: directionsLink(address),
        phone: contact.phone || location?.phone || "",
        email: contact.email,
        whatsappUrl: whatsapp,
        hours: summarizeWeek(ranges),
        social: socials,
        links: footerLinks,
        buttons: [
          ...(bookingUrl ? [{ label: "Reservar", href: bookingUrl }] : []),
          ...(cms ? [{ label: "Preguntas frecuentes", href: "/preguntas-frecuentes" }] : []),
          ...(whatsapp ? [{ label: "Escribinos por WhatsApp", href: whatsapp }] : []),
        ],
      },
    };
  } catch {
    return fallback;
  }
});
