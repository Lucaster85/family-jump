import { connection } from "next/server";
import { getSetting } from "@/core/settings";
import { DEFAULT_BRAND, themeCss } from "@/ui";

/**
 * Aplica la marca del negocio como variables de CSS al SERVIR la página: cambiar los colores en la
 * configuración cambia la app sin reconstruir. Si la configuración no se puede leer, usa la de por defecto.
 */
export async function BrandStyle() {
  await connection();
  let css = themeCss(DEFAULT_BRAND);
  try {
    const brand = await getSetting("business.brand");
    css = themeCss({ primary: brand.primary, secondary: brand.secondary });
  } catch {
    // Sin base disponible la página igual se ve, con la marca por defecto.
  }
  return <style dangerouslySetInnerHTML={{ __html: css }} />;
}
