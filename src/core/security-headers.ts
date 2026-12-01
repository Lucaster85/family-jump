/**
 * Cabeceras de seguridad de toda respuesta (P10): transporte seguro obligatorio, sin detección de
 * tipo, política de referencia estricta, prohibido incrustar la app en otro sitio, permisos del
 * navegador al mínimo y política de contenido con `nonce`.
 */
export interface SecurityHeaderOptions {
  nonce: string;
  appEnv: "local" | "test" | "production";
  /** En desarrollo React necesita `unsafe-eval` para armar los rastros de error. */
  isDevelopment: boolean;
  /** Origen público de los medios (R2), si está configurado, para permitir sus imágenes. */
  mediaOrigin?: string;
}

export function buildContentSecurityPolicy({
  nonce,
  appEnv,
  isDevelopment,
  mediaOrigin,
}: SecurityHeaderOptions): string {
  const images = ["'self'", "data:", "blob:", ...(mediaOrigin ? [mediaOrigin] : [])].join(" ");
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDevelopment ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'nonce-${nonce}'`,
    // Algunos componentes (posicionamiento de diálogos) escriben estilos en atributos.
    "style-src-attr 'unsafe-inline'",
    `img-src ${images}`,
    "font-src 'self'",
    "connect-src 'self'",
    // Solo los reproductores de YouTube (sin cookies) y de Vimeo, que es lo único que acepta la biblioteca de medios.
    // También el desafío de Cloudflare Turnstile (protección del formulario de consulta).
    "frame-src https://www.youtube-nocookie.com https://player.vimeo.com https://challenges.cloudflare.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  // En local se sirve por http: forzar https rompería los recursos.
  if (appEnv !== "local") directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}

export function securityHeaders(options: SecurityHeaderOptions): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Security-Policy": buildContentSecurityPolicy(options),
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "DENY",
    "Permissions-Policy":
      "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  };
  if (options.appEnv !== "local") {
    headers["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains";
  }
  return headers;
}

/** Nonce nuevo e impredecible por pedido. */
export function newNonce(): string {
  return Buffer.from(crypto.randomUUID()).toString("base64");
}
