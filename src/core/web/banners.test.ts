import { describe, expect, it } from "vitest";
import { newId } from "../ids";
import {
  bannerInputSchema,
  bannerState,
  nextBannerChange,
  pickBanner,
  type BannerData,
} from "./banners";

const NOW = new Date("2026-12-10T15:00:00.000Z");
const at = (iso: string) => new Date(iso);

const banner = (over: Partial<BannerData> = {}): BannerData => ({
  id: newId(),
  title: "Verano",
  placement: "site_top",
  imageDesktopId: null,
  imageMobileId: null,
  text: "Promo",
  buttonText: "",
  buttonTarget: "",
  startsAt: null,
  endsAt: null,
  priority: 0,
  active: true,
  ...over,
});

describe("bannerState", () => {
  it("sin fechas y activo se ve siempre; apagado nunca", () => {
    expect(bannerState(banner(), NOW)).toBe("live");
    expect(bannerState(banner({ active: false }), NOW)).toBe("inactive");
  });
  it("antes de comenzar está programado, y al pasar el final está vencido", () => {
    expect(bannerState(banner({ startsAt: at("2026-12-11T00:00:00Z") }), NOW)).toBe("scheduled");
    expect(bannerState(banner({ endsAt: at("2026-12-09T00:00:00Z") }), NOW)).toBe("expired");
    expect(
      bannerState(
        banner({ startsAt: at("2026-12-01T00:00:00Z"), endsAt: at("2026-12-31T00:00:00Z") }),
        NOW,
      ),
    ).toBe("live");
  });
  it("el comienzo es inclusivo y el final es exclusivo", () => {
    expect(bannerState(banner({ startsAt: NOW }), NOW)).toBe("live");
    expect(bannerState(banner({ endsAt: NOW }), NOW)).toBe("expired");
  });
  it("un banner apagado manda sobre sus fechas", () => {
    expect(bannerState(banner({ active: false, startsAt: at("2026-12-11T00:00:00Z") }), NOW)).toBe(
      "inactive",
    );
  });
});

describe("pickBanner", () => {
  it("elige el de mayor prioridad entre los vigentes de esa ubicación", () => {
    const low = banner({ priority: 1 });
    const high = banner({ priority: 9 });
    expect(pickBanner([low, high], "site_top", NOW)).toBe(high);
  });
  it("ignora los de otra ubicación, los apagados, los programados y los vencidos", () => {
    const wrongPlace = banner({ placement: "home_top", priority: 99 });
    const off = banner({ active: false, priority: 98 });
    const future = banner({ startsAt: at("2026-12-20T00:00:00Z"), priority: 97 });
    const past = banner({ endsAt: at("2026-12-01T00:00:00Z"), priority: 96 });
    const ok = banner({ priority: 1 });
    expect(pickBanner([wrongPlace, off, future, past, ok], "site_top", NOW)).toBe(ok);
    expect(pickBanner([wrongPlace, off, future, past], "site_top", NOW)).toBeNull();
    expect(pickBanner([wrongPlace], "home_top", NOW)).toBe(wrongPlace);
  });
  it("en un empate gana el que empezó más tarde, y si no, el más nuevo", () => {
    const older = banner({ priority: 5, startsAt: at("2026-12-01T00:00:00Z") });
    const newer = banner({ priority: 5, startsAt: at("2026-12-05T00:00:00Z") });
    expect(pickBanner([older, newer], "site_top", NOW)).toBe(newer);
    const a = banner({ priority: 5 });
    const b = banner({ priority: 5 });
    const winner = a.id > b.id ? a : b;
    expect(pickBanner([a, b], "site_top", NOW)).toBe(winner);
  });
  it("un banner que vence deja paso al siguiente sin intervención", () => {
    const promo = banner({ priority: 9, endsAt: at("2026-12-10T16:00:00Z") });
    const fallback = banner({ priority: 1 });
    expect(pickBanner([promo, fallback], "site_top", NOW)).toBe(promo);
    expect(pickBanner([promo, fallback], "site_top", at("2026-12-10T16:00:00Z"))).toBe(fallback);
  });
});

describe("nextBannerChange", () => {
  it("es el próximo comienzo o final de un banner activo", () => {
    const soon = banner({ startsAt: at("2026-12-10T18:00:00Z") });
    const later = banner({ endsAt: at("2026-12-31T00:00:00Z") });
    expect(nextBannerChange([later, soon], NOW)?.toISOString()).toBe("2026-12-10T18:00:00.000Z");
  });
  it("ignora lo pasado y lo apagado, y sin cambios por venir es null", () => {
    expect(nextBannerChange([banner({ startsAt: at("2026-12-01T00:00:00Z") })], NOW)).toBeNull();
    expect(
      nextBannerChange([banner({ active: false, startsAt: at("2026-12-20T00:00:00Z") })], NOW),
    ).toBeNull();
    expect(nextBannerChange([], NOW)).toBeNull();
  });
});

describe("bannerInputSchema", () => {
  const input = (over: Record<string, unknown> = {}) => ({
    title: "Verano",
    placement: "site_top",
    imageDesktopId: null,
    imageMobileId: null,
    text: "Promo de verano",
    buttonText: "",
    buttonTarget: "",
    startsAt: "",
    endsAt: "",
    priority: 0,
    active: true,
    ...over,
  });
  it("acepta un banner de solo texto o de solo foto", () => {
    expect(bannerInputSchema.safeParse(input()).success).toBe(true);
    expect(bannerInputSchema.safeParse(input({ text: "", imageMobileId: newId() })).success).toBe(
      true,
    );
  });
  it("necesita texto o foto, y respeta los límites", () => {
    expect(bannerInputSchema.safeParse(input({ text: "" })).success).toBe(false);
    expect(bannerInputSchema.safeParse(input({ title: "" })).success).toBe(false);
    expect(bannerInputSchema.safeParse(input({ text: "x".repeat(121) })).success).toBe(false);
    expect(bannerInputSchema.safeParse(input({ priority: 101 })).success).toBe(false);
    expect(bannerInputSchema.safeParse(input({ priority: 1.5 })).success).toBe(false);
    expect(bannerInputSchema.safeParse(input({ placement: "abajo" })).success).toBe(false);
    expect(bannerInputSchema.safeParse(input({ imageDesktopId: "no-es-id" })).success).toBe(false);
  });
  it("el botón lleva texto y link juntos, y el link tiene que ser seguro", () => {
    expect(bannerInputSchema.safeParse(input({ buttonText: "Ver" })).success).toBe(false);
    expect(bannerInputSchema.safeParse(input({ buttonTarget: "/promos" })).success).toBe(false);
    expect(
      bannerInputSchema.safeParse(input({ buttonText: "Ver", buttonTarget: "/promos" })).success,
    ).toBe(true);
    for (const bad of ["javascript:alert(1)", "//otro.sitio", "http://sin-https.com"])
      expect(
        bannerInputSchema.safeParse(input({ buttonText: "Ver", buttonTarget: bad })).success,
        bad,
      ).toBe(false);
  });
});
