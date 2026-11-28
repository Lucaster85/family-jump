import { getEnv } from "../env";
import { createStorageProvider, type StorageProvider } from "../providers/storage";

export {
  processImage,
  storePublicImage,
  privateFileKey,
  ImageError,
  IMAGE_WIDTHS,
  MAX_IMAGE_BYTES,
  type StoredImage,
} from "./images";

let cached: StorageProvider | undefined;

/** Solo para las pruebas: reemplaza el proveedor (con el doble en memoria). Sin argumento, vuelve al real. */
export function setStorage(provider?: StorageProvider): void {
  cached = provider;
}

/** El proveedor de almacenamiento de este proceso (R2). Falla con un mensaje claro si no está configurado. */
export function getStorage(): StorageProvider {
  cached ??= createStorageProvider(getEnv());
  return cached;
}
