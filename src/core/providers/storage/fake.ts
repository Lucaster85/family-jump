import { createHmac } from "node:crypto";
import {
  DEFAULT_SIGNED_URL_TTL_SECONDS,
  type PutOptions,
  type StorageProvider,
  type StorageSpace,
} from "./index";

interface FakeObject {
  body: Buffer;
  contentType: string;
}

/** Doble de prueba en memoria. El espacio privado solo se abre con un enlace firmado y vigente. */
export class FakeStorageProvider implements StorageProvider {
  readonly publicObjects = new Map<string, FakeObject>();
  readonly privateObjects = new Map<string, FakeObject>();
  private readonly secret = "fake-storage-secret";

  constructor(private readonly now: () => Date = () => new Date()) {}

  async putPublic(key: string, body: Buffer, { contentType }: PutOptions) {
    this.publicObjects.set(key, { body, contentType });
    return { key, url: `https://media.fake.test/${key}` };
  }

  async putPrivate(key: string, body: Buffer, { contentType }: PutOptions) {
    this.privateObjects.set(key, { body, contentType });
    return { key };
  }

  async getPrivate(key: string): Promise<Buffer> {
    const found = this.privateObjects.get(key);
    if (!found) throw new Error("No existe");
    return found.body;
  }

  private sign(key: string, expires: number): string {
    return createHmac("sha256", this.secret).update(`${key}:${expires}`).digest("hex");
  }

  async getPrivateSignedUrl(
    key: string,
    ttlSeconds = DEFAULT_SIGNED_URL_TTL_SECONDS,
  ): Promise<string> {
    const expires = Math.floor(this.now().getTime() / 1000) + ttlSeconds;
    return `https://private.fake.test/${key}?expires=${expires}&signature=${this.sign(key, expires)}`;
  }

  /** Simula abrir un enlace: sin firma válida o vencido, falla; si no, devuelve el archivo. */
  async open(url: string): Promise<{ body: Buffer; contentType: string }> {
    const parsed = new URL(url);
    const key = parsed.pathname.replace(/^\//, "");
    const expires = Number(parsed.searchParams.get("expires"));
    const signature = parsed.searchParams.get("signature");
    if (!signature || signature !== this.sign(key, expires))
      throw new Error("Enlace sin firma válida");
    if (this.now().getTime() / 1000 > expires) throw new Error("El enlace venció");
    const found = this.privateObjects.get(key);
    if (!found) throw new Error("No existe");
    return found;
  }

  async delete(space: StorageSpace, key: string): Promise<void> {
    (space === "public" ? this.publicObjects : this.privateObjects).delete(key);
  }
}
