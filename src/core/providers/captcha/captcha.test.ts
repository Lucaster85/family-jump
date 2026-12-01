import { describe, expect, it, vi } from "vitest";
import {
  createCaptchaProvider,
  FakeCaptchaProvider,
  NoopCaptchaProvider,
  TurnstileCaptchaProvider,
} from "./index";

const reply = (body: unknown, ok = true) =>
  vi.fn(async () => ({ ok, json: async () => body }) as Response);

describe("proveedor de protección contra robots", () => {
  it("sin clave secreta no hay protección y nunca valida", async () => {
    const provider = createCaptchaProvider({});
    expect(provider).toBeInstanceOf(NoopCaptchaProvider);
    expect(provider.enabled).toBe(false);
    expect(await provider.verify("cualquier-cosa")).toBe(false);
  });

  it("con clave secreta se usa Turnstile", () => {
    const provider = createCaptchaProvider({ TURNSTILE_SECRET_KEY: "secreta" });
    expect(provider).toBeInstanceOf(TurnstileCaptchaProvider);
    expect(provider.enabled).toBe(true);
  });

  it("Turnstile: manda la clave secreta, la respuesta y la IP, y valida solo si Cloudflare dice que sí", async () => {
    const fetchImpl = reply({ success: true });
    const provider = new TurnstileCaptchaProvider({
      secret: "secreta",
      fetchImpl: fetchImpl as never,
    });
    expect(await provider.verify("token-1", "200.1.2.3")).toBe(true);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
    const body = init.body as URLSearchParams;
    expect(body.get("secret")).toBe("secreta");
    expect(body.get("response")).toBe("token-1");
    expect(body.get("remoteip")).toBe("200.1.2.3");
  });

  it("Turnstile: no manda la IP si no se conoce", async () => {
    const fetchImpl = reply({ success: true });
    await new TurnstileCaptchaProvider({ secret: "s", fetchImpl: fetchImpl as never }).verify(
      "t",
      "unknown",
    );
    expect(
      (
        (fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1].body as URLSearchParams
      ).has("remoteip"),
    ).toBe(false);
  });

  it("Turnstile: ante cualquier falla da la respuesta por no válida (nunca deja pasar por error)", async () => {
    const make = (fetchImpl: unknown) =>
      new TurnstileCaptchaProvider({ secret: "s", fetchImpl: fetchImpl as never });
    expect(await make(reply({ success: false })).verify("t")).toBe(false);
    expect(await make(reply({})).verify("t")).toBe(false);
    expect(await make(reply({ success: true }, false)).verify("t")).toBe(false);
    expect(await make(reply({ success: "true" })).verify("t")).toBe(false);
    expect(
      await make(
        vi.fn(async () => {
          throw new Error("sin red");
        }),
      ).verify("t"),
    ).toBe(false);
    expect(
      await make(
        vi.fn(async () => ({
          ok: true,
          json: async () => {
            throw new Error("no es JSON");
          },
        })),
      ).verify("t"),
    ).toBe(false);
  });

  it("Turnstile: una respuesta vacía o enorme ni siquiera se consulta", async () => {
    const fetchImpl = reply({ success: true });
    const provider = new TurnstileCaptchaProvider({ secret: "s", fetchImpl: fetchImpl as never });
    expect(await provider.verify("")).toBe(false);
    expect(await provider.verify("x".repeat(2049))).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("el doble de prueba acepta solo ok-token y registra lo que se le consultó", async () => {
    const fake = new FakeCaptchaProvider();
    expect(await fake.verify("ok-token", "1.2.3.4")).toBe(true);
    expect(await fake.verify("otro")).toBe(false);
    expect(fake.calls).toHaveLength(2);
  });
});
