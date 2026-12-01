import type { CaptchaProvider } from "./index";

export interface TurnstileOptions {
  secret: string;
  /** Para las pruebas. */
  fetchImpl?: typeof fetch;
  endpoint?: string;
  timeoutMs?: number;
}

/**
 * Cloudflare Turnstile. Se valida **del lado del servidor**: el navegador manda la respuesta del
 * widget y acá se la consulta a Cloudflare con la clave secreta. Si Cloudflare no responde a tiempo
 * o contesta mal, la respuesta se da por no válida (nunca se deja pasar por error).
 */
export class TurnstileCaptchaProvider implements CaptchaProvider {
  readonly enabled = true;

  constructor(private readonly options: TurnstileOptions) {}

  async verify(token: string, clientIp?: string): Promise<boolean> {
    if (!token || token.length > 2048) return false;
    const {
      secret,
      fetchImpl = fetch,
      endpoint = "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      timeoutMs = 5000,
    } = this.options;
    const body = new URLSearchParams({ secret, response: token });
    if (clientIp && clientIp !== "unknown") body.set("remoteip", clientIp);
    try {
      const response = await fetchImpl(endpoint, {
        method: "POST",
        body,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) return false;
      const result = (await response.json()) as { success?: boolean };
      return result.success === true;
    } catch {
      return false;
    }
  }
}
