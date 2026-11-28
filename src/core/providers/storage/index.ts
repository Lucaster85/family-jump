import type { Env } from "../../env";
import { FakeStorageProvider } from "./fake";
import { R2StorageProvider } from "./real";

export type StorageSpace = "public" | "private";

export interface StoredObject {
  space: StorageSpace;
  key: string;
}

export interface PutOptions {
  contentType: string;
}

/**
 * Contrato del almacenamiento de archivos. Dos espacios (docs/14, sección 4):
 * - **público**: medios de la web y logo; se sirven por una dirección pública.
 * - **privado**: firmas, PDF, importaciones y adjuntos; solo se entregan con un enlace firmado de
 *   corta duración, generado **después** de `authorize`.
 */
export interface StorageProvider {
  /** Guarda en el espacio público y devuelve su dirección pública. */
  putPublic(key: string, body: Buffer, options: PutOptions): Promise<{ key: string; url: string }>;
  /** Guarda en el espacio privado. No tiene dirección pública. */
  putPrivate(key: string, body: Buffer, options: PutOptions): Promise<{ key: string }>;
  /** Lee un archivo privado desde el servidor (por ejemplo, para procesar una importación). Nunca va a un cliente. */
  getPrivate(key: string): Promise<Buffer>;
  /** Enlace firmado para abrir un archivo privado. Vence a los `ttlSeconds` (5 minutos por defecto). */
  getPrivateSignedUrl(key: string, ttlSeconds?: number): Promise<string>;
  delete(space: StorageSpace, key: string): Promise<void>;
}

export const DEFAULT_SIGNED_URL_TTL_SECONDS = 300;

type StorageEnv = Pick<
  Env,
  | "R2_ENDPOINT"
  | "R2_ACCESS_KEY_ID"
  | "R2_SECRET_ACCESS_KEY"
  | "R2_PUBLIC_BUCKET"
  | "R2_PUBLIC_BASE_URL"
  | "R2_PRIVATE_BUCKET"
>;

/** ¿Están todas las variables del almacenamiento? */
export function storageConfigured(env: StorageEnv): boolean {
  return Boolean(
    env.R2_ENDPOINT &&
    env.R2_ACCESS_KEY_ID &&
    env.R2_SECRET_ACCESS_KEY &&
    env.R2_PUBLIC_BUCKET &&
    env.R2_PUBLIC_BASE_URL &&
    env.R2_PRIVATE_BUCKET,
  );
}

/** Crea el proveedor real (Cloudflare R2) con las variables de entorno. */
export function createStorageProvider(env: StorageEnv): StorageProvider {
  if (!storageConfigured(env)) {
    throw new Error("Falta configurar el almacenamiento (variables R2_*, ver .env.example).");
  }
  return new R2StorageProvider({
    endpoint: env.R2_ENDPOINT!,
    accessKeyId: env.R2_ACCESS_KEY_ID!,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY!,
    publicBucket: env.R2_PUBLIC_BUCKET!,
    privateBucket: env.R2_PRIVATE_BUCKET!,
    publicBaseUrl: env.R2_PUBLIC_BASE_URL!,
  });
}

export { FakeStorageProvider, R2StorageProvider };
