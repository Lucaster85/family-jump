import { getSetting } from "@/core/settings";

/** Nombre comercial del negocio (de la configuración). Si no se puede leer, el nombre de la plataforma. */
export async function getBusinessName(): Promise<string> {
  try {
    return (await getSetting("business.identity")).name;
  } catch {
    return "Family Jump";
  }
}
