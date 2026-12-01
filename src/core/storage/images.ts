import { newId } from "../ids";
import type { StorageProvider } from "../providers/storage";

/** Anchos de cada imagen subida. */
export const IMAGE_WIDTHS = [480, 960, 1600] as const;
/** Límite de tamaño del archivo subido: 10 MB. */
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
/** Tipos aceptados, detectados por CONTENIDO (no por extensión ni por el tipo que declare el cliente). */
export const ALLOWED_IMAGE_FORMATS = ["jpeg", "png", "webp"] as const;
const MAX_INPUT_PIXELS = 40_000_000;

export class ImageError extends Error {
  constructor(
    readonly code: "too_large" | "invalid_type" | "unreadable" | "empty",
    message: string,
  ) {
    super(message);
    this.name = "ImageError";
  }
}

export interface ImageVariant {
  width: number;
  height: number;
  contentType: "image/webp";
  data: Buffer;
}

/**
 * Valida y procesa una imagen subida: acepta solo JPG, PNG y WebP (rechaza SVG y todo lo demás),
 * hasta 10 MB; la re-codifica a WebP en tres anchos (sin agrandar) y **descarta los metadatos**,
 * incluida la ubicación. Respeta la orientación de la foto antes de quitar los metadatos.
 */
export async function processImage(input: Buffer): Promise<ImageVariant[]> {
  if (input.length === 0) throw new ImageError("empty", "El archivo está vacío.");
  if (input.length > MAX_IMAGE_BYTES)
    throw new ImageError("too_large", "La imagen pesa más de 10 MB.");

  const { default: sharp } = await import("sharp");
  let format: string | undefined;
  let originalWidth: number | undefined;
  try {
    const metadata = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS }).metadata();
    format = metadata.format;
    originalWidth = metadata.autoOrient?.width ?? metadata.width;
  } catch {
    throw new ImageError(
      "invalid_type",
      "El archivo no es una imagen válida. Usá JPG, PNG o WebP.",
    );
  }
  if (!format || !(ALLOWED_IMAGE_FORMATS as readonly string[]).includes(format)) {
    throw new ImageError("invalid_type", "Solo se aceptan imágenes JPG, PNG o WebP.");
  }

  try {
    const variants: ImageVariant[] = [];
    const seen = new Set<number>();
    for (const target of IMAGE_WIDTHS) {
      // Sin agrandar: si la original es más chica, se usa su ancho (una sola vez).
      const width = originalWidth ? Math.min(target, originalWidth) : target;
      if (seen.has(width)) continue;
      seen.add(width);
      const { data, info } = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS })
        .rotate() // aplica la orientación EXIF antes de descartar los metadatos
        .resize({ width, withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer({ resolveWithObject: true }); // sin .withMetadata(): no conserva EXIF, ubicación ni perfiles
      variants.push({ width, height: info.height, contentType: "image/webp", data });
    }
    return variants;
  } catch {
    throw new ImageError("unreadable", "No pudimos procesar la imagen. Probá con otra.");
  }
}

export interface StoredImage {
  /** Identificador de la imagen (ULID). Los archivos se nombran con él, nunca con el nombre subido. */
  id: string;
  variants: { width: number; height: number; key: string; url: string }[];
}

/**
 * Procesa una imagen y la guarda en el espacio PÚBLICO en sus tamaños. Las claves las genera el
 * sistema (ULID): `media/<id>/<ancho>.webp`.
 */
export async function storePublicImage(
  storage: StorageProvider,
  input: Buffer,
): Promise<StoredImage> {
  const variants = await processImage(input);
  const id = newId();
  const stored: StoredImage["variants"] = [];
  for (const variant of variants) {
    const key = `media/${id}/${variant.width}.webp`;
    const { url } = await storage.putPublic(key, variant.data, {
      contentType: variant.contentType,
    });
    stored.push({ width: variant.width, height: variant.height, key, url });
  }
  return { id, variants: stored };
}

/** Clave de un archivo privado: la genera el sistema; la extensión sale del tipo, no del nombre subido. */
export function privateFileKey(folder: string, extension: string): string {
  const safeFolder = folder.replace(/[^a-z0-9-]/gi, "").toLowerCase();
  const safeExtension = extension.replace(/[^a-z0-9]/gi, "").toLowerCase();
  return `${safeFolder}/${newId()}${safeExtension ? `.${safeExtension}` : ""}`;
}
