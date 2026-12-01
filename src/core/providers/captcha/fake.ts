import type { CaptchaProvider } from "./index";

/** Doble de prueba: acepta solo el token `ok-token` y guarda lo que se le consultó. */
export class FakeCaptchaProvider implements CaptchaProvider {
  readonly enabled = true;
  readonly calls: { token: string; clientIp?: string }[] = [];
  async verify(token: string, clientIp?: string): Promise<boolean> {
    this.calls.push({ token, clientIp });
    return token === "ok-token";
  }
}
