// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { createBlock, type Block } from "@/core/web/blocks";
import type { MediaItemView } from "@/core/web/media-view";
import { PageBlocks, type MediaMap } from "./page-blocks";

afterEach(cleanup);

const IMAGE_ID = "01HZX0000000000000000000AA";
const VIDEO_ID = "01HZX0000000000000000000BB";

const media: MediaMap = {
  [IMAGE_ID]: {
    id: IMAGE_ID,
    kind: "image",
    altText: "Chicos saltando",
    tags: [],
    thumbnailUrl: "https://m.test/480.webp",
    fullUrl: "https://m.test/1600.webp",
    sources: [
      { width: 480, url: "https://m.test/480.webp" },
      { width: 1600, url: "https://m.test/1600.webp" },
    ],
    width: 1600,
    height: 800,
    provider: null,
    externalId: null,
  } satisfies MediaItemView,
  [VIDEO_ID]: {
    id: VIDEO_ID,
    kind: "video_embed",
    altText: "Recorrido",
    tags: [],
    thumbnailUrl: null,
    fullUrl: null,
    sources: [],
    width: null,
    height: null,
    provider: "youtube",
    externalId: "dQw4w9WgXcQ",
  } satisfies MediaItemView,
};

const block = (type: Block["type"], data: Record<string, unknown>): Block => ({
  ...createBlock(type),
  data,
});

describe("PageBlocks", () => {
  it("la portada muestra título, subtítulo, botón y la foto de fondo con sus tamaños", () => {
    const { container } = render(
      <PageBlocks
        media={media}
        blocks={[
          block("hero", {
            mediaId: IMAGE_ID,
            title: "Bienvenidos",
            subtitle: "A saltar",
            buttonText: "Reservar",
            buttonTarget: "/reservar",
          }),
        ]}
      />,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Bienvenidos" })).toBeInTheDocument();
    expect(screen.getByText("A saltar")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Reservar" })).toHaveAttribute("href", "/reservar");
    const img = container.querySelector("img")!;
    expect(img).toHaveAttribute("srcset", expect.stringContaining("480w"));
  });

  it("el video de la portada se incrusta solo desde el reproductor de YouTube, en una caja cerrada", () => {
    const { container } = render(
      <PageBlocks media={media} blocks={[block("hero", { mediaId: VIDEO_ID, title: "Mirá", subtitle: "", buttonText: "", buttonTarget: "" })]} />,
    );
    const iframe = container.querySelector("iframe")!;
    expect(iframe.getAttribute("src")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(iframe.getAttribute("sandbox")).toBe("allow-scripts allow-same-origin allow-presentation");
  });

  it("un botón con un link peligroso no se dibuja", () => {
    render(
      <PageBlocks
        media={media}
        blocks={[block("hero", { mediaId: null, title: "Hola", subtitle: "", buttonText: "Clic", buttonTarget: "javascript:alert(1)" })]}
      />,
    );
    expect(screen.queryByRole("link", { name: "Clic" })).toBeNull();
  });

  it("el texto se dibuja como texto enriquecido y nunca como HTML", () => {
    const { container } = render(
      <PageBlocks
        media={media}
        blocks={[block("text", { heading: "Nosotros", body: "Con **negrita** <script>alert(1)</script>" })]}
      />,
    );
    expect(screen.getByRole("heading", { level: 2, name: "Nosotros" })).toBeInTheDocument();
    expect(container.querySelector("strong")?.textContent).toBe("negrita");
    expect(container.querySelector("script")).toBeNull();
  });

  it("una imagen con su pie y su link; si el medio ya no existe, el bloque se omite sin romper", () => {
    const { container, rerender } = render(
      <PageBlocks
        media={media}
        blocks={[block("image", { mediaId: IMAGE_ID, caption: "Nuestro local", linkTarget: "https://ejemplo.com" })]}
      />,
    );
    expect(screen.getByText("Nuestro local")).toBeInTheDocument();
    expect(container.querySelector("a")).toHaveAttribute("href", "https://ejemplo.com/");
    expect(screen.getByRole("img", { name: "Chicos saltando" })).toBeInTheDocument();

    rerender(
      <PageBlocks
        media={{}}
        blocks={[block("image", { mediaId: IMAGE_ID, caption: "Nuestro local", linkTarget: "" }), block("text", { heading: "", body: "Sigue acá" })]}
      />,
    );
    expect(screen.queryByText("Nuestro local")).toBeNull();
    expect(screen.getByText("Sigue acá")).toBeInTheDocument();
  });

  it("una imagen que apunta a un video no se dibuja", () => {
    render(<PageBlocks media={media} blocks={[block("image", { mediaId: VIDEO_ID, caption: "x", linkTarget: "" })]} />);
    expect(screen.queryByText("x")).toBeNull();
  });
});
