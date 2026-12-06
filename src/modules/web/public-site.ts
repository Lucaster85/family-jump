import { onlineBookingAvailable } from "@/core/bookings/payment";
import { cache } from "react";
import { publicLegalLinks } from "@/core/consents";
import { getDb } from "@/core/db/client";
import { summarizeWeek } from "@/core/hours";
import { enabledModules } from "@/core/modules";
import { getSetting } from "@/core/settings";
import { cachedContent, directionsLink, safeLink, socialLink, whatsappLink } from "@/core/web";
import { publicMediaUrl } from "@/modules/_shared/brand";
import { loadNavigation } from "@/core/web/navigation-store";
import { getActiveBanners } from "./banners";
import { loadPrimaryLocation } from "./location";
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
    // Se guarda unos segundos (y se vacía al editar): una visita no cuesta varias consultas a la base.
    return await cachedContent("site", async () => {
      const [identity, brand, contact, social, web, modules] = await Promise.all([
        getSetting("business.identity"),
        getSetting("business.brand"),
        getSetting("business.contact"),
        getSetting("business.social"),
        getSetting("business.web"),
        enabledModules(),
      ]);
      const cms = modules.includes("cms");
      const db = getDb();
      const banners = await getActiveBanners(db);
      // El menú que armó el local (si lo armó); si no, el automático. Con el módulo de la web apagado no hay menú propio.
      const headerMenu = cms ? await loadNavigation(db, "header") : null;
      const footerLinks = cms ? ((await loadNavigation(db, "footer")) ?? []) : [];
      const legalLinks = modules.includes("consents") ? await publicLegalLinks(db) : [];

      const primary = await loadPrimaryLocation(db);
      const ranges = primary?.ranges ?? [];

      const address = contact.address || primary?.address || "";
      // A20 (etapa 4): la dirección cargada por el local, o la reserva online si está disponible.
      const bookingUrl =
        safeLink(web.bookingUrl) ?? ((await onlineBookingAvailable()) ? "/reservar" : null);
      const whatsapp = whatsappLink(contact.whatsapp);
      const socials = [
        { label: "Instagram", href: socialLink("instagram", social.instagram) },
        { label: "Facebook", href: socialLink("facebook", social.facebook) },
        { label: "TikTok", href: socialLink("tiktok", social.tiktok) },
      ].filter((entry): entry is { label: string; href: string } => entry.href !== null);

      const value: PublicFrameData = {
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
          phone: contact.phone || primary?.phone || "",
          email: contact.email,
          whatsappUrl: whatsapp,
          hours: summarizeWeek(ranges),
          social: socials,
          links: footerLinks,
          legal: legalLinks,
          buttons: [
            ...(bookingUrl ? [{ label: "Reservar", href: bookingUrl }] : []),
            ...(cms ? [{ label: "Preguntas frecuentes", href: "/preguntas-frecuentes" }] : []),
            ...(whatsapp ? [{ label: "Escribinos por WhatsApp", href: whatsapp }] : []),
          ],
        },
      };
      // Lo armado vale hasta que cambie un banner (empieza o termina) o hasta que alguien lo vacíe al editar.
      return { value, validUntil: banners.nextChange };
    });
  } catch {
    return fallback;
  }
});
