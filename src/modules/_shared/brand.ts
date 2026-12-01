import { getEnv } from "@/core/env";
import { getSetting } from "@/core/settings";

/** Nombre comercial del negocio (de la configuración). Si no se puede leer, el nombre de la plataforma. */
export async function getBusinessName(): Promise<string> {
  try {
    return (await getSetting("business.identity")).name;
  } catch {
    return "Family Jump";
  }
}

/** Dirección pública del logo (en el espacio público de medios), o `null` si no hay logo o medios. */
export function publicMediaUrl(key: string | null): string | null {
  const base = getEnv().R2_PUBLIC_BASE_URL?.replace(/\/$/, "");
  return key && base ? `${base}/${key}` : null;
}
