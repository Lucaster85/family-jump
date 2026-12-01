import { describe, expect, it } from "vitest";
import { buildContentSecurityPolicy, newNonce, securityHeaders } from "./security-headers";

const base = { nonce: "abc123", appEnv: "production" as const, isDevelopment: false };

describe("cabeceras de seguridad", () => {
  it("la política de contenido usa el nonce y prohíbe lo demás", () => {
    const csp = buildContentSecurityPolicy(base);
    expect(csp).toContain("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(csp).toContain("style-src 'self' 'nonce-abc123'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("upgrade-insecure-requests");
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).not.toMatch(/script-src[^;]*unsafe-inline/);
  });

  it("solo deja incrustar los reproductores de YouTube (sin cookies) y de Vimeo, y el desafío de Turnstile", () => {
    const csp = buildContentSecurityPolicy(base);
    expect(csp).toContain(
      "frame-src https://www.youtube-nocookie.com https://player.vimeo.com https://challenges.cloudflare.com",
    );
    expect(csp).not.toMatch(/frame-src[^;]*\*/);
    expect(csp).not.toMatch(/frame-src[^;]*http:/);
  });

  it("solo en desarrollo permite unsafe-eval", () => {
    expect(buildContentSecurityPolicy({ ...base, isDevelopment: true })).toContain("'unsafe-eval'");
  });

  it("en local no fuerza https, para que los recursos carguen por http", () => {
    expect(buildContentSecurityPolicy({ ...base, appEnv: "local" })).not.toContain(
      "upgrade-insecure-requests",
    );
    expect(
      securityHeaders({ ...base, appEnv: "local" })["Strict-Transport-Security"],
    ).toBeUndefined();
  });

  it("permite las imágenes del origen de medios configurado", () => {
    const csp = buildContentSecurityPolicy({ ...base, mediaOrigin: "https://media.ejemplo.com" });
    expect(csp).toContain("img-src 'self' data: blob: https://media.ejemplo.com");
  });

  it("incluye las demás cabeceras fuera de local", () => {
    const headers = securityHeaders(base);
    expect(headers["Strict-Transport-Security"]).toContain("max-age=");
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["X-Frame-Options"]).toBe("DENY");
    expect(headers["Permissions-Policy"]).toContain("camera=()");
  });

  it("el nonce es distinto en cada pedido", () => {
    expect(newNonce()).not.toBe(newNonce());
    expect(newNonce().length).toBeGreaterThanOrEqual(24);
  });
});
