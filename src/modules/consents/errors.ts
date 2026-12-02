import { LegalError } from "@/core/consents";
import { CustomerError } from "@/core/customers";
import { ActionError } from "@/modules/_shared/errors";

/** Corre una operación del núcleo de consentimientos y convierte sus errores esperados en mensajes. */
export async function asAction<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof LegalError || error instanceof CustomerError)
      throw new ActionError(error.code, error.message);
    throw error;
  }
}
