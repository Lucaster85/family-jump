import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  type S3Client,
} from "@aws-sdk/client-s3";
import { describe, expect, it, vi } from "vitest";
import {
  FakeStorageProvider,
  R2StorageProvider,
  createStorageProvider,
  storageConfigured,
} from "./index";

const env = {
  R2_ENDPOINT: "https://abc123.r2.cloudflarestorage.com",
  R2_ACCESS_KEY_ID: "AKIAEXAMPLE",
  R2_SECRET_ACCESS_KEY: "secreto-de-prueba",
  R2_PUBLIC_BUCKET: "medios",
  R2_PUBLIC_BASE_URL: "https://media.ejemplo.com/",
  R2_PRIVATE_BUCKET: "privado",
};

describe("almacenamiento: proveedor real (R2)", () => {
  it("sin todas las variables no se puede crear y lo dice", () => {
    expect(storageConfigured(env)).toBe(true);
    expect(storageConfigured({ ...env, R2_PRIVATE_BUCKET: undefined })).toBe(false);
    expect(() => createStorageProvider({ ...env, R2_PRIVATE_BUCKET: undefined })).toThrow(
      /almacenamiento/,
    );
    expect(createStorageProvider(env)).toBeInstanceOf(R2StorageProvider);
  });

  it("guarda en el bucket público con caché largo y devuelve la dirección pública", async () => {
    const send = vi.fn<(command: unknown) => Promise<object>>(async () => ({}));
    const provider = new R2StorageProvider({
      endpoint: env.R2_ENDPOINT,
      accessKeyId: env.R2_ACCESS_KEY_ID,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY,
      publicBucket: "medios",
      privateBucket: "privado",
      publicBaseUrl: env.R2_PUBLIC_BASE_URL,
      client: { send } as unknown as S3Client,
    });
    const result = await provider.putPublic("media/X/480.webp", Buffer.from("x"), {
      contentType: "image/webp",
    });
    expect(result).toEqual({
      key: "media/X/480.webp",
      url: "https://media.ejemplo.com/media/X/480.webp",
    });
    const command = send.mock.calls[0][0] as unknown as PutObjectCommand;
    expect(command).toBeInstanceOf(PutObjectCommand);
    expect(command.input).toMatchObject({
      Bucket: "medios",
      Key: "media/X/480.webp",
      ContentType: "image/webp",
    });
    expect(command.input.CacheControl).toContain("immutable");
  });

  it("guarda lo privado en el bucket privado, sin caché y sin dirección pública", async () => {
    const send = vi.fn<(command: unknown) => Promise<object>>(async () => ({}));
    const provider = new R2StorageProvider({
      endpoint: env.R2_ENDPOINT,
      accessKeyId: env.R2_ACCESS_KEY_ID,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY,
      publicBucket: "medios",
      privateBucket: "privado",
      publicBaseUrl: env.R2_PUBLIC_BASE_URL,
      client: { send } as unknown as S3Client,
    });
    const result = await provider.putPrivate("firmas/Y.pdf", Buffer.from("x"), {
      contentType: "application/pdf",
    });
    expect(result).toEqual({ key: "firmas/Y.pdf" });
    const command = send.mock.calls[0][0] as unknown as PutObjectCommand;
    expect(command.input).toMatchObject({ Bucket: "privado", CacheControl: "private, no-store" });

    await provider.delete("private", "firmas/Y.pdf");
    const del = send.mock.calls[1][0] as unknown as DeleteObjectCommand;
    expect(del).toBeInstanceOf(DeleteObjectCommand);
    expect(del.input).toMatchObject({ Bucket: "privado", Key: "firmas/Y.pdf" });
    await provider.delete("public", "media/X/480.webp");
    expect((send.mock.calls[2][0] as unknown as DeleteObjectCommand).input.Bucket).toBe("medios");
  });

  it("genera un enlace firmado de corta duración (5 minutos por defecto) para el bucket privado", async () => {
    const provider = createStorageProvider(env);
    const url = new URL(await provider.getPrivateSignedUrl("firmas/Y.pdf"));
    // Con R2 el bucket va en el host (estilo virtual-hosted) y la clave en la ruta.
    expect(url.host.startsWith("privado.")).toBe(true);
    expect(url.pathname).toBe("/firmas/Y.pdf");
    expect(url.searchParams.get("X-Amz-Expires")).toBe("300");
    expect(url.searchParams.get("X-Amz-Signature")).toBeTruthy();
    const custom = new URL(await provider.getPrivateSignedUrl("firmas/Y.pdf", 60));
    expect(custom.searchParams.get("X-Amz-Expires")).toBe("60");
    expect(GetObjectCommand).toBeDefined();
  });
});

describe("almacenamiento: doble de prueba", () => {
  it("un archivo privado no se puede abrir sin el enlace firmado y el enlace vence", async () => {
    let now = new Date("2026-03-16T12:00:00Z");
    const storage = new FakeStorageProvider(() => now);
    await storage.putPrivate("firmas/Z.pdf", Buffer.from("contenido"), {
      contentType: "application/pdf",
    });

    // Sin firma o con una firma falsa: no abre.
    await expect(storage.open("https://private.fake.test/firmas/Z.pdf")).rejects.toThrow(/firma/);
    await expect(
      storage.open("https://private.fake.test/firmas/Z.pdf?expires=9999999999&signature=falsa"),
    ).rejects.toThrow(/firma/);

    const url = await storage.getPrivateSignedUrl("firmas/Z.pdf");
    expect((await storage.open(url)).body.toString()).toBe("contenido");

    now = new Date(now.getTime() + 4 * 60_000);
    await expect(storage.open(url)).resolves.toBeDefined();
    now = new Date(now.getTime() + 2 * 60_000); // pasaron 6 minutos: venció
    await expect(storage.open(url)).rejects.toThrow(/venció/);
  });

  it("el servidor puede leer un archivo privado directamente", async () => {
    const storage = new FakeStorageProvider();
    await storage.putPrivate("imports/a.csv", Buffer.from("a,b"), { contentType: "text/csv" });
    expect((await storage.getPrivate("imports/a.csv")).toString()).toBe("a,b");
    await expect(storage.getPrivate("imports/no-existe.csv")).rejects.toThrow();
    await storage.delete("private", "imports/a.csv");
    await expect(storage.getPrivate("imports/a.csv")).rejects.toThrow();
  });

  it("no hay forma de leer lo privado por el espacio público", async () => {
    const storage = new FakeStorageProvider();
    await storage.putPrivate("a/b.pdf", Buffer.from("x"), { contentType: "application/pdf" });
    expect(storage.publicObjects.has("a/b.pdf")).toBe(false);
  });
});
