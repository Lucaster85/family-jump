import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { getDb, type DbExecutor } from "@/core/db/client";
import { DEFAULT_TIME_ZONE, nowUtc, toLocalInput } from "@/core/dates";
import { locations, mediaAssets } from "@/core/db/schema";
import { isModuleEnabled } from "@/core/modules";
import {
  bannerState,
  nextBannerChange,
  pickBanner,
  type BannerData,
  type BannerState,
  type MediaItemView,
} from "@/core/web";
import { loadBanners } from "@/core/web/banner-store";
import type { BannerView } from "@/ui";
import { toMediaView } from "./media";

/** Zona horaria del negocio: la de la primera sede activa, o la de Argentina. */
export async function businessTimeZone(db: DbExecutor): Promise<string> {
  const [location] = await db
    .select({ timezone: locations.timezone })
    .from(locations)
    .where(and(eq(locations.isActive, true), isNull(locations.archivedAt)))
    .orderBy(asc(locations.name))
    .limit(1);
  return location?.timezone ?? DEFAULT_TIME_ZONE;
}

async function mediaFor(db: DbExecutor, banners: readonly BannerData[]) {
  const ids = [
    ...new Set(
      banners
        .flatMap((banner) => [banner.imageDesktopId, banner.imageMobileId])
        .filter((id): id is string => !!id),
    ),
  ];
  const map = new Map<string, MediaItemView>();
  if (ids.length === 0) return map;
  for (const row of await db.select().from(mediaAssets).where(inArray(mediaAssets.id, ids)))
    if (row.kind === "image") map.set(row.id, toMediaView(row));
  return map;
}

/** Lo que dibuja la web a partir de un banner: con las fotos ya resueltas. */
export function toBannerView(banner: BannerData, media: Map<string, MediaItemView>): BannerView {
  const desktop = banner.imageDesktopId ? (media.get(banner.imageDesktopId) ?? null) : null;
  const mobile = banner.imageMobileId ? (media.get(banner.imageMobileId) ?? null) : null;
  return {
    text: banner.text,
    buttonText: banner.buttonText,
    buttonHref: banner.buttonTarget,
    // Si falta una de las dos imágenes, se usa la otra en los dos tamaños de pantalla.
    desktop: desktop ?? mobile,
    mobile: mobile ?? desktop,
  };
}

export interface ActiveBanners {
  siteTop: BannerView | null;
  homeTop: BannerView | null;
  /** Próximo instante en que empieza o termina algún banner: hasta entonces lo que se muestra no cambia. */
  nextChange: Date | null;
}

/** Los banners que se ven ahora: uno por ubicación. Con el módulo de la web apagado, ninguno. */
export async function getActiveBanners(
  db: DbExecutor = getDb(),
  now: Date = nowUtc(),
): Promise<ActiveBanners> {
  if (!(await isModuleEnabled("cms"))) return { siteTop: null, homeTop: null, nextChange: null };
  const all = await loadBanners(db);
  const siteTop = pickBanner(all, "site_top", now);
  const homeTop = pickBanner(all, "home_top", now);
  const media = await mediaFor(
    db,
    [siteTop, homeTop].filter((b): b is BannerData => b !== null),
  );
  return {
    siteTop: siteTop ? toBannerView(siteTop, media) : null,
    homeTop: homeTop ? toBannerView(homeTop, media) : null,
    nextChange: nextBannerChange(all, now),
  };
}

export interface BannerListItem extends BannerData {
  /** Para el formulario: la fecha y hora como las ve la persona (hora del negocio). */
  startsAtLocal: string;
  endsAtLocal: string;
  /** ISO, para mostrar en el navegador. */
  startsAtIso: string | null;
  endsAtIso: string | null;
  state: BannerState;
  desktop: MediaItemView | null;
  mobile: MediaItemView | null;
}

/** Todos los banners para la pantalla de administración, con su estado hoy. Los que se ven primero van arriba. */
export async function listBanners(
  db: DbExecutor = getDb(),
  now: Date = nowUtc(),
): Promise<{ items: BannerListItem[]; timeZone: string }> {
  const [all, timeZone] = await Promise.all([loadBanners(db), businessTimeZone(db)]);
  const media = await mediaFor(db, all);
  const order: Record<BannerState, number> = { live: 0, scheduled: 1, inactive: 2, expired: 3 };
  const items = all
    .map((banner): BannerListItem => {
      const desktop = banner.imageDesktopId ? (media.get(banner.imageDesktopId) ?? null) : null;
      const mobile = banner.imageMobileId ? (media.get(banner.imageMobileId) ?? null) : null;
      return {
        ...banner,
        startsAtLocal: banner.startsAt ? toLocalInput(banner.startsAt, timeZone) : "",
        endsAtLocal: banner.endsAt ? toLocalInput(banner.endsAt, timeZone) : "",
        startsAtIso: banner.startsAt?.toISOString() ?? null,
        endsAtIso: banner.endsAt?.toISOString() ?? null,
        state: bannerState(banner, now),
        desktop,
        mobile,
      };
    })
    .sort(
      (a, b) =>
        order[a.state] - order[b.state] || b.priority - a.priority || b.id.localeCompare(a.id),
    );
  return { items, timeZone };
}
