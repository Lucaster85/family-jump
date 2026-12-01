import type * as React from "react";
import { getCaptcha } from "@/core/captcha";
import { getSetting } from "@/core/settings";
import { InquiryForm } from "./components/inquiry-form";

/**
 * El formulario de consulta listo para poner en una página, o `null` si no corresponde mostrarlo:
 * hace falta la clave secreta en el servidor y la clave pública en la configuración de la plataforma.
 */
export async function buildInquiryForm(): Promise<React.ReactNode | null> {
  if (!getCaptcha().enabled) return null;
  const { turnstileSiteKey } = await getSetting("platform.captcha");
  return turnstileSiteKey ? <InquiryForm siteKey={turnstileSiteKey} /> : null;
}
