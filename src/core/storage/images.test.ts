import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { FakeStorageProvider } from "../providers/storage";
import {
  IMAGE_WIDTHS,
  ImageError,
  MAX_IMAGE_BYTES,
  privateFileKey,
  processImage,
  storePublicImage,
} from "./images";

const noise = (width: number, height: number) => ({
  create: { width, height, channels: 3 as const, background: { r: 200, g: 80, b: 40 } },
});

async function jpeg(width = 2400, height = 1600, options: { exif?: boolean } = {}) {
  let image = sharp(noise(width, height));
  if (options.exif) {
    image = image.withExif({
      IFD0: { ImageDescription: "foto-de-la-casa-de-ana", Copyright: "secreto" },
    });
  }
  return image.jpeg().toBuffer();
}

const png = () => sharp(noise(800, 600)).png().toBuffer();
const webp = () => sharp(noise(800, 600)).webp().toBuffer();

describe("procesamiento de imágenes", () => {
  it("re-codifica a WebP en tres anchos (480, 960 y 1600)", async () => {
    const variants = await processImage(await jpeg());
    expect(variants.map((v) => v.width)).toEqual([...IMAGE_WIDTHS]);
    for (const variant of variants) {
      const metadata = await sharp(variant.data).metadata();
      expect(metadata.format).toBe("webp");
      expect(metadata.width).toBe(variant.width);
      expect(variant.contentType).toBe("image/webp");
    }
  });

  it("acepta JPG, PNG y WebP", async () => {
    for (const make of [jpeg, png, webp]) {
      expect((await processImage(await make())).length).toBeGreaterThan(0);
    }
  });

  it("no agranda una imagen chica: no repite anchos", async () => {
    const variants = await processImage(await jpeg(700, 500));
    expect(variants.map((v) => v.width)).toEqual([480, 700]);
  });

  it("descarta los metadatos, incluida la ubicación", async () => {
    const original = await jpeg(1200, 800, { exif: true });
    expect((await sharp(original).metadata()).exif).toBeDefined(); // la original los traía
    for (const variant of await processImage(original)) {
      const metadata = await sharp(variant.data).metadata();
      expect(metadata.exif).toBeUndefined();
      expect(metadata.icc).toBeUndefined();
      expect(variant.data.toString("latin1")).not.toContain("foto-de-la-casa-de-ana");
      expect(variant.data.toString("latin1")).not.toContain("secreto");
    }
  });

  it("respeta la orientación de la foto antes de quitar los metadatos", async () => {
    const rotated = await sharp(noise(1000, 400))
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();
    const [first] = await processImage(rotated);
    const metadata = await sharp(first.data).metadata();
    expect(metadata.height).toBeGreaterThan(metadata.width!); // quedó vertical
  });

  it("rechaza SVG, aunque el nombre o el tipo declarado digan otra cosa", async () => {
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script></svg>',
    );
    await expect(processImage(svg)).rejects.toMatchObject({ code: "invalid_type" });
  });

  it("rechaza un archivo con extensión falsa (un texto o un PDF disfrazado de imagen)", async () => {
    await expect(
      processImage(Buffer.from("esto no es una foto, solo se llama foto.jpg")),
    ).rejects.toBeInstanceOf(ImageError);
    await expect(
      processImage(Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj")),
    ).rejects.toMatchObject({ code: "invalid_type" });
  });

  it("rechaza formatos que la librería lee pero no se aceptan (GIF, TIFF)", async () => {
    const gif = await sharp(noise(50, 50)).gif().toBuffer();
    const tiff = await sharp(noise(50, 50)).tiff().toBuffer();
    await expect(processImage(gif)).rejects.toMatchObject({ code: "invalid_type" });
    await expect(processImage(tiff)).rejects.toMatchObject({ code: "invalid_type" });
  });

  it("rechaza un archivo de más de 10 MB y uno vacío", async () => {
    await expect(processImage(Buffer.alloc(MAX_IMAGE_BYTES + 1))).rejects.toMatchObject({
      code: "too_large",
    });
    await expect(processImage(Buffer.alloc(0))).rejects.toMatchObject({ code: "empty" });
  });
});

describe("guardado de imágenes", () => {
  it("guarda las tres versiones en el espacio público con claves generadas por el sistema", async () => {
    const storage = new FakeStorageProvider();
    const stored = await storePublicImage(storage, await jpeg());
    expect(stored.variants.map((v) => v.width)).toEqual([...IMAGE_WIDTHS]);
    for (const variant of stored.variants) {
      expect(variant.key).toMatch(new RegExp(`^media/${stored.id}/${variant.width}\\.webp$`));
      expect(variant.url).toBe(`https://media.fake.test/${variant.key}`);
      expect(storage.publicObjects.get(variant.key)?.contentType).toBe("image/webp");
    }
    expect(storage.publicObjects.size).toBe(3);
    expect(storage.privateObjects.size).toBe(0);
  });

  it("una imagen inválida no guarda nada", async () => {
    const storage = new FakeStorageProvider();
    await expect(storePublicImage(storage, Buffer.from("no es imagen"))).rejects.toBeInstanceOf(
      ImageError,
    );
    expect(storage.publicObjects.size).toBe(0);
  });

  it("las claves privadas las genera el sistema, nunca con el nombre que subió la persona", () => {
    const key = privateFileKey("Firmas/../", "PDF");
    expect(key).toMatch(/^firmas\/[0-9A-HJKMNP-TV-Z]{26}\.pdf$/);
    expect(privateFileKey("imports", "")).toMatch(/^imports\/[0-9A-HJKMNP-TV-Z]{26}$/);
  });
});
