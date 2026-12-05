import { CatalogError } from "@/core/catalog";
import { ActionError } from "@/modules/_shared/errors";

/** Corre una operación del núcleo del catálogo y convierte sus errores esperados en mensajes para la persona. */
export async function asAction<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof CatalogError) throw new ActionError(error.code, error.message);
    throw error;
  }
}
