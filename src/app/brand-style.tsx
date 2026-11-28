import { headers } from "next/headers";
import { getSetting } from "@/core/settings";
import { DEFAULT_BRAND, themeCss } from "@/ui";

/**
 * Aplica la marca del negocio como variables de CSS al SERVIR la página: cambiar los colores en la
 * configuración cambia la app sin reconstruir. Si la configuración no se puede leer, usa la de por
 * defecto. El estilo lleva el `nonce` del pedido (política de contenido).
 */
export async function BrandStyle() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  let css = themeCss(DEFAULT_BRAND);
  try {
    const brand = await getSetting("business.brand");
    css = themeCss({ primary: brand.primary, secondary: brand.secondary });
  } catch {
    // Sin base disponible la página igual se ve, con la marca por defecto.
  }
  return <style nonce={nonce} dangerouslySetInnerHTML={{ __html: css }} />;
}
