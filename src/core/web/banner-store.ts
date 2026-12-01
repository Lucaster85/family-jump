import { eq, or } from "drizzle-orm";
import type { DbExecutor } from "../db/client";
import { banners } from "../db/schema";
import type { BannerData, BannerPlacement } from "./banners";

/** Lectura de los banners (la lógica de cuál se muestra está en `banners.ts`). */

type BannerRow = typeof banners.$inferSelect;

export function toBannerData(row: BannerRow): BannerData {
  return {
    id: row.id,
    title: row.title,
    placement: row.placement as BannerPlacement,
    imageDesktopId: row.imageDesktopId,
    imageMobileId: row.imageMobileId,
    text: row.text ?? "",
    buttonText: row.buttonText ?? "",
    buttonTarget: row.buttonTarget ?? "",
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    priority: row.priority,
    active: row.active,
  };
}

export async function loadBanners(db: DbExecutor): Promise<BannerData[]> {
  const rows = await db.select().from(banners);
  return rows.map(toBannerData);
}

/** Chequeo de "en uso" de la biblioteca de medios: los banners que usan la foto, activos o no. */
export async function bannerMediaUsage(db: DbExecutor, mediaId: string): Promise<string[]> {
  const rows = await db
    .select({ title: banners.title })
    .from(banners)
    .where(or(eq(banners.imageDesktopId, mediaId), eq(banners.imageMobileId, mediaId)));
  return rows.map((row) => `el banner «${row.title}»`);
}
