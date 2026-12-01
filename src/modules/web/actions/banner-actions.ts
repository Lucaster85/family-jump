"use server";

import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { fromLocalInput } from "@/core/dates";
import type { DbExecutor } from "@/core/db/client";
import { banners, mediaAssets } from "@/core/db/schema";
import { newId } from "@/core/ids";
import { bannerInputSchema, type BannerInput } from "@/core/web";
import { defineAction } from "@/modules/_shared/action";
import { ActionError } from "@/modules/_shared/errors";
import { businessTimeZone } from "../banners";

const access = { kind: "staff", permission: "web.manage" } as const;
const id = z.string().length(26);
const notFound = () => new ActionError("not_found", "Ese banner ya no existe.");

/** Las fotos elegidas tienen que existir en la biblioteca y ser fotos (no videos). */
async function checkImages(db: DbExecutor, input: BannerInput) {
  const ids = [input.imageDesktopId, input.imageMobileId].filter(
    (value): value is string => !!value,
  );
  if (ids.length === 0) return;
  const rows = await db
    .select({ id: mediaAssets.id, kind: mediaAssets.kind })
    .from(mediaAssets)
    .where(inArray(mediaAssets.id, ids));
  const kinds = new Map(rows.map((row) => [row.id, row.kind]));
  for (const mediaId of ids) {
    if (!kinds.has(mediaId))
      throw new ActionError("media_missing", "La foto elegida ya no existe en la biblioteca.");
    if (kinds.get(mediaId) !== "image")
      throw new ActionError("media_not_image", "El banner necesita fotos, no videos.");
  }
}

/** Pasa las fechas que escribió la persona (hora del negocio) a los instantes UTC que se guardan. */
function toWindow(input: BannerInput, timeZone: string) {
  const parse = (value: string, label: string) => {
    if (!value) return null;
    try {
      return fromLocalInput(value, timeZone);
    } catch {
      throw new ActionError("invalid_date", `${label} no es una fecha y hora válida.`);
    }
  };
  const startsAt = parse(input.startsAt, "El comienzo");
  const endsAt = parse(input.endsAt, "El final");
  if (startsAt && endsAt && endsAt.getTime() <= startsAt.getTime())
    throw new ActionError("invalid_window", "El final tiene que ser posterior al comienzo.");
  return { startsAt, endsAt };
}

/**
 * Crea o edita un banner. Las fechas se interpretan en la hora del negocio. Aparece el activo y
 * vigente de mayor prioridad de cada ubicación; fuera de su ventana desaparece solo.
 */
export const saveBannerAction = defineAction({
  name: "banners.save",
  invalidatesWebContent: true,
  access,
  input: z.object({ id: id.optional(), banner: bannerInputSchema }),
  transactional: true,
  handler: async ({ id: bannerId, banner }, { db }) => {
    await checkImages(db, banner);
    const { startsAt, endsAt } = toWindow(banner, await businessTimeZone(db));
    const values = {
      title: banner.title,
      placement: banner.placement,
      imageDesktopId: banner.imageDesktopId,
      imageMobileId: banner.imageMobileId,
      text: banner.text || null,
      buttonText: banner.buttonText || null,
      buttonTarget: banner.buttonTarget || null,
      startsAt,
      endsAt,
      priority: banner.priority,
      active: banner.active,
    };
    if (bannerId) {
      const [row] = await db
        .select({ id: banners.id })
        .from(banners)
        .where(eq(banners.id, bannerId));
      if (!row) throw notFound();
      await db.update(banners).set(values).where(eq(banners.id, bannerId));
      return { id: bannerId };
    }
    const created = newId();
    await db.insert(banners).values({ id: created, ...values });
    return { id: created };
  },
});

export const setBannerActiveAction = defineAction({
  name: "banners.setActive",
  invalidatesWebContent: true,
  access,
  input: z.object({ id, active: z.boolean() }),
  transactional: true,
  handler: async ({ id, active }, { db }) => {
    const [row] = await db.select({ id: banners.id }).from(banners).where(eq(banners.id, id));
    if (!row) throw notFound();
    await db.update(banners).set({ active }).where(eq(banners.id, id));
  },
});

export const deleteBannerAction = defineAction({
  name: "banners.delete",
  invalidatesWebContent: true,
  access,
  input: z.object({ id }),
  transactional: true,
  handler: async ({ id }, { db }) => {
    const [row] = await db.select({ id: banners.id }).from(banners).where(eq(banners.id, id));
    if (!row) throw notFound();
    await db.delete(banners).where(eq(banners.id, id));
  },
});
