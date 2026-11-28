import { describe, expect, it } from "vitest";
import { clientIpFrom } from "./client-ip";

const headers = (values: Record<string, string>) => new Headers(values);

describe("dirección IP del pedido", () => {
  it("toma la última entrada de x-forwarded-for: la que agrega el proxy, no la que inventa el cliente", () => {
    expect(clientIpFrom(headers({ "x-forwarded-for": "203.0.113.9" }))).toBe("203.0.113.9");
    // El cliente manda una IP falsa por delante; el proxy agrega la verdadera al final.
    expect(clientIpFrom(headers({ "x-forwarded-for": "1.2.3.4, 5.6.7.8, 203.0.113.9" }))).toBe(
      "203.0.113.9",
    );
    expect(clientIpFrom(headers({ "x-forwarded-for": " 1.2.3.4 ,  203.0.113.9 " }))).toBe(
      "203.0.113.9",
    );
  });

  it("sin x-forwarded-for usa x-real-ip, y sin nada, 'unknown'", () => {
    expect(clientIpFrom(headers({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
    expect(clientIpFrom(headers({}))).toBe("unknown");
    expect(clientIpFrom(undefined)).toBe("unknown");
    expect(clientIpFrom(headers({ "x-forwarded-for": " , " }))).toBe("unknown");
  });
});
