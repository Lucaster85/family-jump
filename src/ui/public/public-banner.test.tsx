// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { MediaItemView } from "@/core/web/media-view";
import { PublicBanner, type BannerView } from "./public-banner";

afterEach(cleanup);

const photo = (name: string): MediaItemView => ({
  id: name,
  kind: "image",
  altText: "",
  tags: [],
  thumbnailUrl: `https://m.test/${name}-480.webp`,
  fullUrl: `https://m.test/${name}-1600.webp`,
  sources: [
    { width: 480, url: `https://m.test/${name}-480.webp` },
    { width: 1600, url: `https://m.test/${name}-1600.webp` },
  ],
  width: 1600,
  height: 600,
  provider: null,
  externalId: null,
});

const base: BannerView = { text: "Promo de verano", buttonText: "", buttonHref: "", desktop: null, mobile: null };

describe("PublicBanner", () => {
  it("sin fotos es una franja con el texto, y el botón solo si hay texto y link seguro", () => {
    const { rerender } = render(<PublicBanner banner={base} />);
    expect(screen.getByText("Promo de verano")).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
    rerender(<PublicBanner banner={{ ...base, buttonText: "Ver", buttonHref: "/promos" }} />);
    expect(screen.getByRole("link", { name: "Ver" })).toHaveAttribute("href", "/promos");
    rerender(<PublicBanner banner={{ ...base, buttonText: "Ver", buttonHref: "javascript:alert(1)" }} />);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("con las dos fotos usa una para cada tamaño de pantalla", () => {
    const { container } = render(
      <PublicBanner banner={{ ...base, desktop: photo("escritorio"), mobile: photo("celular") }} />,
    );
    expect(container.querySelector("source")?.getAttribute("media")).toBe("(min-width: 768px)");
    expect(container.querySelector("source")?.getAttribute("srcset")).toContain("escritorio");
    expect(container.querySelector("img")?.getAttribute("src")).toContain("celular");
  });

  it("forzar el diseño (vista previa) usa la foto de ese tamaño, sin cambiar con la pantalla", () => {
    const banner = { ...base, desktop: photo("escritorio"), mobile: photo("celular") };
    const mobile = render(<PublicBanner banner={banner} layout="mobile" />);
    expect(mobile.container.querySelector("source")).toBeNull();
    expect(mobile.container.querySelector("img")?.getAttribute("src")).toContain("celular");
    mobile.unmount();
    const desktop = render(<PublicBanner banner={banner} layout="desktop" />);
    expect(desktop.container.querySelector("img")?.getAttribute("src")).toContain("escritorio");
  });
});
