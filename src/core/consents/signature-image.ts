import sharp from "sharp";

/**
 * Imagen de la firma que manda el navegador (K8): un PNG en base64 (o `data:image/png;base64,…`).
 * Se valida, se vuelve a codificar con `sharp` (sin metadatos) y se rechaza una firma en blanco.
 */

export const MAX_SIGNATURE_BYTES = 300 * 1024;
const MIN_INK_PIXELS = 40;

export class SignatureImageError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "SignatureImageError";
  }
}

function decode(input: string): Buffer {
  const base64 = input.startsWith("data:") ? input.slice(input.indexOf(",") + 1) : input;
  if (!/^[A-Za-z0-9+/=\s]+$/.test(base64))
    throw new SignatureImageError("signature_invalid", "La firma no se pudo leer. Probá de nuevo.");
  return Buffer.from(base64, "base64");
}

/** Devuelve la firma como PNG limpio, o falla con un mensaje para la persona. */
export async function processSignatureImage(input: string): Promise<Buffer> {
  // Un base64 de 300 KB ocupa unos 400 KB de texto: se corta antes de decodificar.
  if (input.length > Math.ceil((MAX_SIGNATURE_BYTES * 4) / 3) + 100)
    throw new SignatureImageError(
      "signature_too_big",
      "La firma es demasiado grande. Probá de nuevo.",
    );
  const buffer = decode(input);
  if (buffer.length === 0 || buffer.length > MAX_SIGNATURE_BYTES)
    throw new SignatureImageError(
      "signature_too_big",
      "La firma es demasiado grande. Probá de nuevo.",
    );

  let metadata: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;
  try {
    metadata = await sharp(buffer).metadata();
  } catch {
    throw new SignatureImageError("signature_invalid", "La firma no se pudo leer. Probá de nuevo.");
  }
  if (metadata.format !== "png")
    throw new SignatureImageError("signature_invalid", "La firma no se pudo leer. Probá de nuevo.");
  const { width = 0, height = 0 } = metadata;
  if (width < 300 || width > 2000 || height < 100 || height > 1000)
    throw new SignatureImageError(
      "signature_size",
      "El tamaño de la firma no es válido. Probá de nuevo.",
    );

  // Tinta: píxeles visibles y oscuros. Una firma en blanco (o casi) no sirve.
  const { data, info } = await sharp(buffer)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let ink = 0;
  for (let i = 0; i < data.length; i += info.channels) {
    const alpha = data[i + 3];
    const light = (data[i] + data[i + 1] + data[i + 2]) / 3;
    if (alpha > 64 && light < 160 && ++ink >= MIN_INK_PIXELS) break;
  }
  if (ink < MIN_INK_PIXELS)
    throw new SignatureImageError(
      "signature_blank",
      "Falta la firma: firmá con el dedo en el recuadro.",
    );

  // Se vuelve a codificar sobre fondo blanco: sin metadatos y lista para el PDF.
  return sharp(buffer).flatten({ background: "#ffffff" }).png({ compressionLevel: 9 }).toBuffer();
}
