import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { processSignatureImage, SignatureImageError } from "./signature-image";

async function png(width: number, height: number, ink: boolean) {
  const base = sharp({
    create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  });
  const stroke = Buffer.from(
    `<svg width="${width}" height="${height}"><path d="M20 ${height / 2} C 120 10, 220 ${height - 10}, ${width - 20} ${height / 2}" stroke="black" stroke-width="6" fill="none"/></svg>`,
  );
  const image = ink ? base.composite([{ input: stroke }]) : base;
  return (await image.png().toBuffer()).toString("base64");
}

async function failure(input: string) {
  try {
    await processSignatureImage(input);
    return null;
  } catch (error) {
    return error instanceof SignatureImageError ? error.code : "otro";
  }
}

describe("imagen de la firma", () => {
  it("acepta una firma con trazo, con o sin el prefijo data:, y la devuelve como PNG", async () => {
    const data = await png(600, 200, true);
    const result = await processSignatureImage(`data:image/png;base64,${data}`);
    expect((await sharp(result).metadata()).format).toBe("png");
    await expect(processSignatureImage(data)).resolves.toBeInstanceOf(Buffer);
  });

  it("rechaza una firma en blanco", async () => {
    expect(await failure(await png(600, 200, false))).toBe("signature_blank");
  });

  it("rechaza tamaños fuera de rango, otro formato, basura y archivos enormes", async () => {
    expect(await failure(await png(100, 50, true))).toBe("signature_size");
    const jpeg = (
      await sharp({ create: { width: 600, height: 200, channels: 3, background: "#fff" } })
        .jpeg()
        .toBuffer()
    ).toString("base64");
    expect(await failure(jpeg)).toBe("signature_invalid");
    expect(await failure("esto no es una imagen <script>")).toBe("signature_invalid");
    expect(await failure("A".repeat(500_000))).toBe("signature_too_big");
  });
});
