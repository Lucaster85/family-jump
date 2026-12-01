import { getEnv } from "./env";
import { createCaptchaProvider, type CaptchaProvider } from "./providers/captcha";

let cached: CaptchaProvider | undefined;

/** Solo para las pruebas: reemplaza el proveedor. Sin argumento, vuelve al real. */
export function setCaptcha(provider?: CaptchaProvider): void {
  cached = provider;
}

/** El proveedor de la protección contra robots de este proceso. */
export function getCaptcha(): CaptchaProvider {
  cached ??= createCaptchaProvider(getEnv());
  return cached;
}
