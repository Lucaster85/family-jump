import { FakeCaptchaProvider } from "./fake";
import { NoopCaptchaProvider } from "./none";
import { TurnstileCaptchaProvider } from "./real";

/**
 * Contrato de la protección contra robots de los formularios públicos (`docs/14`, sección 7). El
 * proveedor real es Cloudflare Turnstile; sin la clave secreta, `none` no valida nada y los
 * formularios que la necesitan **no se muestran**.
 */
export interface CaptchaProvider {
  /** `false` si no hay protección configurada: el formulario no se ofrece. */
  readonly enabled: boolean;
  /** `true` solo si el proveedor confirma que la respuesta es válida. Ante cualquier falla, `false`. */
  verify(token: string, clientIp?: string): Promise<boolean>;
}

/** Elige el proveedor según haya o no clave secreta. */
export function createCaptchaProvider(env: { TURNSTILE_SECRET_KEY?: string }): CaptchaProvider {
  return env.TURNSTILE_SECRET_KEY
    ? new TurnstileCaptchaProvider({ secret: env.TURNSTILE_SECRET_KEY })
    : new NoopCaptchaProvider();
}

export { FakeCaptchaProvider, NoopCaptchaProvider, TurnstileCaptchaProvider };
