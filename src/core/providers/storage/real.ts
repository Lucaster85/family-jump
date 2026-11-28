import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
  DEFAULT_SIGNED_URL_TTL_SECONDS,
  type PutOptions,
  type StorageProvider,
  type StorageSpace,
} from "./index";

export interface R2Options {
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBucket: string;
  privateBucket: string;
  /** Dirección pública del espacio público (sin barra final). */
  publicBaseUrl: string;
  /** Para las pruebas. */
  client?: S3Client;
}

/** Proveedor real sobre Cloudflare R2 (compatible con S3). */
export class R2StorageProvider implements StorageProvider {
  private readonly client: S3Client;

  constructor(private readonly options: R2Options) {
    this.client =
      options.client ??
      new S3Client({
        region: "auto",
        endpoint: options.endpoint,
        credentials: { accessKeyId: options.accessKeyId, secretAccessKey: options.secretAccessKey },
      });
  }

  private bucketOf(space: StorageSpace): string {
    return space === "public" ? this.options.publicBucket : this.options.privateBucket;
  }

  async putPublic(key: string, body: Buffer, { contentType }: PutOptions) {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.options.publicBucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        // Las claves son únicas por archivo (ULID): se pueden guardar en caché por mucho tiempo.
        CacheControl: "public, max-age=31536000, immutable",
      }),
    );
    return { key, url: `${this.options.publicBaseUrl.replace(/\/$/, "")}/${key}` };
  }

  async putPrivate(key: string, body: Buffer, { contentType }: PutOptions) {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.options.privateBucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        CacheControl: "private, no-store",
      }),
    );
    return { key };
  }

  async getPrivate(key: string): Promise<Buffer> {
    const response = await this.client.send(
      new GetObjectCommand({ Bucket: this.options.privateBucket, Key: key }),
    );
    if (!response.Body) throw new Error("El archivo no tiene contenido");
    return Buffer.from(await response.Body.transformToByteArray());
  }

  async getPrivateSignedUrl(
    key: string,
    ttlSeconds = DEFAULT_SIGNED_URL_TTL_SECONDS,
  ): Promise<string> {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({ Bucket: this.options.privateBucket, Key: key }),
      {
        expiresIn: ttlSeconds,
      },
    );
  }

  async delete(space: StorageSpace, key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucketOf(space), Key: key }));
  }
}
