import { describe, expect, it, vi } from "vitest";
import {
  FakeEmailProvider,
  NoopEmailProvider,
  ResendEmailProvider,
  createEmailProvider,
} from "./index";

const email = { to: "ana@ejemplo.com", subject: "Hola", html: "<p>Hola</p>", text: "Hola" };

describe("proveedores de email", () => {
  it("elige el proveedor según EMAIL_PROVIDER", () => {
    expect(createEmailProvider({ EMAIL_PROVIDER: "none" })).toBeInstanceOf(NoopEmailProvider);
    expect(
      createEmailProvider({
        EMAIL_PROVIDER: "resend",
        RESEND_API_KEY: "re_x",
        EMAIL_FROM: "a@b.com",
      }),
    ).toBeInstanceOf(ResendEmailProvider);
    expect(new NoopEmailProvider().enabled).toBe(false);
  });

  it("el proveedor none no envía", async () => {
    await expect(new NoopEmailProvider().send()).rejects.toThrow(/EMAIL_PROVIDER=none/);
  });

  it("el doble guarda los envíos, devuelve un identificador y simula fallos", async () => {
    const fake = new FakeEmailProvider();
    expect(await fake.send(email)).toEqual({ messageId: "fake-1" });
    expect(fake.sent).toEqual([email]);
    fake.failNext(new Error("caído"));
    await expect(fake.send(email)).rejects.toThrow("caído");
    expect(fake.sent).toHaveLength(1);
    expect(await fake.send(email)).toEqual({ messageId: "fake-2" });
  });

  it("Resend envía con la clave y el remitente, y devuelve el identificador", async () => {
    const fetchImpl = vi.fn(
      async () => new Response(JSON.stringify({ id: "msg_123" }), { status: 200 }),
    );
    const provider = new ResendEmailProvider({
      apiKey: "re_secret",
      from: "Salto <no-reply@salto.com>",
      fetchImpl,
    });
    expect(await provider.send(email)).toEqual({ messageId: "msg_123" });

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer re_secret");
    expect(JSON.parse(init.body as string)).toMatchObject({
      from: "Salto <no-reply@salto.com>",
      to: ["ana@ejemplo.com"],
      subject: "Hola",
    });
  });

  it("Resend: un error del servicio falla sin volcar el cuerpo", async () => {
    const fetchImpl = vi.fn(
      async () => new Response("detalles internos con datos", { status: 422 }),
    );
    const provider = new ResendEmailProvider({ apiKey: "k", from: "a@b.com", fetchImpl });
    await expect(provider.send(email)).rejects.toThrow("Resend respondió 422");
    await expect(provider.send(email)).rejects.not.toThrow(/detalles internos/);
  });

  it("Resend: una respuesta sin identificador es un error", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    const provider = new ResendEmailProvider({ apiKey: "k", from: "a@b.com", fetchImpl });
    await expect(provider.send(email)).rejects.toThrow(/identificador/);
  });
});
