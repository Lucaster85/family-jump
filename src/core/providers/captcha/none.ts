import type { CaptchaProvider } from "./index";

/** Sin clave secreta: no hay protección, así que nunca da por válida una respuesta. */
export class NoopCaptchaProvider implements CaptchaProvider {
  readonly enabled = false;
  async verify(): Promise<boolean> {
    return false;
  }
}
