import { z } from "zod";
import { isId } from "../ids";
import { isSafeLink } from "./links";

/**
 * Banners promocionales (`docs/08`, sección 3): imagen para escritorio y para celular, texto y un botón,
 * con una ventana de fechas. Lógica pura: qué banner se muestra y en qué estado está cada uno.
 */

export const BANNER_PLACEMENTS = [
  { value: "site_top", label: "Arriba de todas las páginas" },
  { value: "home_top", label: "Arriba del inicio" },
] as const;

export type BannerPlacement = (typeof BANNER_PLACEMENTS)[number]["value"];

export interface BannerData {
  id: string;
  title: string;
  placement: BannerPlacement;
  imageDesktopId: string | null;
  imageMobileId: string | null;
  text: string;
  buttonText: string;
  buttonTarget: string;
  startsAt: Date | null;
  endsAt: Date | null;
  priority: number;
  active: boolean;
}

export type BannerState = "inactive" | "scheduled" | "live" | "expired";

/** `inactive` (apagado a mano), `scheduled` (todavía no empieza), `live` (se ve hoy) o `expired` (ya terminó). */
export function bannerState(
  banner: Pick<BannerData, "active" | "startsAt" | "endsAt">,
  now: Date,
): BannerState {
  if (!banner.active) return "inactive";
  if (banner.startsAt && banner.startsAt.getTime() > now.getTime()) return "scheduled";
  if (banner.endsAt && banner.endsAt.getTime() <= now.getTime()) return "expired";
  return "live";
}

/**
 * El banner que se muestra en una ubicación: entre los que están en vigencia, el de **mayor prioridad**.
 * Si hay empate, el que empezó más tarde (el más nuevo); si todavía empatan, el de identificador mayor.
 */
export function pickBanner<T extends BannerData>(
  banners: readonly T[],
  placement: BannerPlacement,
  now: Date,
): T | null {
  const live = banners.filter(
    (banner) => banner.placement === placement && bannerState(banner, now) === "live",
  );
  live.sort(
    (a, b) =>
      b.priority - a.priority ||
      (b.startsAt?.getTime() ?? 0) - (a.startsAt?.getTime() ?? 0) ||
      b.id.localeCompare(a.id),
  );
  return live[0] ?? null;
}

/**
 * Próximo instante en que cambia lo que se muestra (empieza o termina algún banner activo). Sirve para
 * saber hasta cuándo vale un contenido guardado en caché. `null` si no hay ningún cambio por venir.
 */
export function nextBannerChange(
  banners: readonly Pick<BannerData, "active" | "startsAt" | "endsAt">[],
  now: Date,
): Date | null {
  let next: Date | null = null;
  for (const banner of banners) {
    if (!banner.active) continue;
    for (const instant of [banner.startsAt, banner.endsAt]) {
      if (instant && instant.getTime() > now.getTime() && (!next || instant < next)) next = instant;
    }
  }
  return next;
}

const mediaRef = z.string().refine(isId, "La foto elegida no es válida");
const shortText = (label: string, max: number) =>
  z.string().trim().max(max, `${label} tiene como máximo ${max} caracteres`);

/** Lo que carga la persona. Las fechas llegan como las ve ella ("AAAA-MM-DDTHH:mm", hora del negocio) o vacías. */
export const bannerInputSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Falta el nombre")
      .max(80, "El nombre tiene como máximo 80 caracteres"),
    placement: z.enum(["site_top", "home_top"]),
    imageDesktopId: mediaRef.nullable(),
    imageMobileId: mediaRef.nullable(),
    text: shortText("El texto", 120),
    buttonText: shortText("El texto del botón", 30),
    buttonTarget: shortText("El link", 300).refine(
      isSafeLink,
      "El link tiene que empezar con https:// o ser una dirección del sitio (como /cumples)",
    ),
    startsAt: z.string().trim(),
    endsAt: z.string().trim(),
    priority: z.number().int("La prioridad es un número entero").min(0).max(100),
    active: z.boolean(),
  })
  .refine((value) => value.buttonText.length > 0 === value.buttonTarget.length > 0, {
    message: "El botón necesita el texto y el link juntos (o ninguno de los dos)",
    path: ["buttonText"],
  })
  .refine((value) => value.text.length > 0 || value.imageDesktopId || value.imageMobileId, {
    message: "El banner necesita un texto o una imagen",
    path: ["text"],
  });

export type BannerInput = z.infer<typeof bannerInputSchema>;
