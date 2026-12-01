import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  cachedContent,
  invalidateWebContent,
  setContentCacheClock,
  setContentCacheTtl,
} from "./content-cache";

let now = 1_000_000;
beforeEach(() => {
  now = 1_000_000;
  setContentCacheClock(() => now);
  setContentCacheTtl(30_000);
});
afterEach(() => {
  setContentCacheClock();
  setContentCacheTtl(30_000);
});

const counter = () => {
  let calls = 0;
  return {
    get calls() {
      return calls;
    },
    load: (value: string, validUntil?: Date | null) => async () => {
      calls++;
      return { value: `${value}${calls}`, validUntil };
    },
  };
};

describe("caché de contenido de la web", () => {
  it("guarda lo leído y no vuelve a leer mientras sea vigente", async () => {
    const c = counter();
    expect(await cachedContent("a", c.load("v"))).toBe("v1");
    expect(await cachedContent("a", c.load("v"))).toBe("v1");
    expect(c.calls).toBe(1);
    expect(await cachedContent("b", c.load("w"))).toBe("w2");
  });

  it("vence solo a los 30 segundos", async () => {
    const c = counter();
    await cachedContent("a", c.load("v"));
    now += 29_999;
    expect(await cachedContent("a", c.load("v"))).toBe("v1");
    now += 1;
    expect(await cachedContent("a", c.load("v"))).toBe("v2");
  });

  it("vaciar la caché hace que lo publicado se vea al instante", async () => {
    const c = counter();
    await cachedContent("pagina", c.load("vieja"));
    invalidateWebContent();
    expect(await cachedContent("pagina", c.load("nueva"))).toBe("nueva2");
  });

  it("si se sabe a qué hora cambia el contenido, no se usa después de esa hora (un banner que vence)", async () => {
    const c = counter();
    const banner = new Date(now + 5_000); // el banner termina en 5 segundos
    await cachedContent("sitio", c.load("con-banner", banner));
    now += 4_999;
    expect(await cachedContent("sitio", c.load("con-banner", banner))).toBe("con-banner1");
    now += 1;
    expect(await cachedContent("sitio", c.load("sin-banner"))).toBe("sin-banner2");
  });

  it("un contenido que ya está vencido al leerlo no se guarda", async () => {
    const c = counter();
    await cachedContent("x", c.load("v", new Date(now - 1)));
    await cachedContent("x", c.load("v"));
    expect(c.calls).toBe(2);
  });

  it("dos pedidos a la vez leen una sola vez", async () => {
    let calls = 0;
    const load = async () => {
      calls++;
      await new Promise((resolve) => setTimeout(resolve, 5));
      return { value: "dato" };
    };
    const [a, b] = await Promise.all([cachedContent("k", load), cachedContent("k", load)]);
    expect([a, b]).toEqual(["dato", "dato"]);
    expect(calls).toBe(1);
  });

  it("si se vacía mientras se lee, lo leído no se guarda (podría estar viejo)", async () => {
    let calls = 0;
    const slow = async () => {
      calls++;
      await new Promise((resolve) => setTimeout(resolve, 10));
      return { value: `viejo${calls}` };
    };
    const pending = cachedContent("k", slow);
    invalidateWebContent();
    expect(await pending).toBe("viejo1");
    expect(await cachedContent("k", slow)).toBe("viejo2");
    expect(calls).toBe(2);
  });

  it("un error no se guarda: el pedido siguiente vuelve a intentar", async () => {
    let calls = 0;
    const flaky = async () => {
      calls++;
      if (calls === 1) throw new Error("base caída");
      return { value: "ok" };
    };
    await expect(cachedContent("k", flaky)).rejects.toThrow("base caída");
    expect(await cachedContent("k", flaky)).toBe("ok");
  });

  it("con tiempo de vida 0 no hay caché", async () => {
    setContentCacheTtl(0);
    const c = counter();
    await cachedContent("a", c.load("v"));
    await cachedContent("a", c.load("v"));
    expect(c.calls).toBe(2);
  });

  it("no crece sin límite: pasado el tope descarta lo más viejo", async () => {
    const c = counter();
    for (let i = 0; i < 520; i++) await cachedContent(`k${i}`, c.load("v"));
    const before = c.calls;
    await cachedContent("k519", c.load("v")); // reciente: sigue guardado
    expect(c.calls).toBe(before);
    await cachedContent("k0", c.load("v")); // el más viejo ya no está
    expect(c.calls).toBe(before + 1);
  });
});
