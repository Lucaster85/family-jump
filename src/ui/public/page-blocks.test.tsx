// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { createBlock, type Block } from "@/core/web/blocks";
import type { MediaItemView } from "@/core/web/media-view";
import { PageBlocks, type MediaMap, type PageContext } from "./page-blocks";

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

const context = (over: Partial<PageContext> = {}): PageContext => ({
  bookingUrl: "/reservar",
  whatsappUrl: "https://wa.me/5491155550000",
  contact: {
    brandName: "Salto Alto",
    note: "",
    address: "Calle 1",
    directionsUrl: "https://www.google.com/maps/search/?api=1&query=Calle%201",
    phone: "11 5555-0000",
    email: "hola@ejemplo.com",
    whatsappUrl: "https://wa.me/5491155550000",
    hours: [{ days: "Lun a Vie", hours: "10:00 a 20:00" }],
    social: [{ label: "Instagram", href: "https://www.instagram.com/saltoalto" }],
    links: [],
    buttons: [],
  },
  faq: [],
  inquiryForm: null,
  ...over,
});

describe("PageBlocks: bloques de contenido", () => {
  it("tarjetas: título, texto, foto y link; sin título no se dibuja; link peligroso descartado", () => {
    const { container } = render(
      <PageBlocks
        media={media}
        blocks={[
          block("cards", {
            heading: "Accesos",
            items: [
              { mediaId: IMAGE_ID, title: "Cumples", text: "Festejá con nosotros", linkTarget: "/cumples" },
              { mediaId: null, title: "Sin link", text: "", linkTarget: "javascript:alert(1)" },
              { mediaId: null, title: "", text: "No debe verse", linkTarget: "" },
            ],
          }),
        ]}
      />,
    );
    expect(screen.getByRole("heading", { level: 2, name: "Accesos" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Cumples/ })).toHaveAttribute("href", "/cumples");
    expect(screen.getByText("Sin link")).toBeInTheDocument();
    expect(screen.queryByText("No debe verse")).toBeNull();
    expect([...container.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual(["/cumples"]);
  });

  it("atracciones y galería muestran sus fotos y omiten lo que no existe", () => {
    render(
      <PageBlocks
        media={media}
        blocks={[
          block("attractions", {
            heading: "Atracciones",
            items: [{ mediaId: IMAGE_ID, name: "Trampolín", description: "Para todos" }, { mediaId: null, name: "", description: "x" }],
          }),
          block("gallery", { heading: "Fotos", mediaIds: [IMAGE_ID, VIDEO_ID, "01HZX0000000000000000000ZZ"] }),
        ]}
      />,
    );
    expect(screen.getByText("Trampolín")).toBeInTheDocument();
    expect(screen.getByText("Para todos")).toBeInTheDocument();
    // La galería deja solo la foto: un video o un medio que no existe no se dibuja.
    expect(screen.getAllByRole("img", { name: "Chicos saltando" })).toHaveLength(2);
  });

  it("cumpleaños y eventos: texto enriquecido, foto y botón", () => {
    render(
      <PageBlocks
        media={media}
        blocks={[
          block("events", {
            title: "Cumpleaños",
            body: "Con **todo** incluido",
            mediaId: IMAGE_ID,
            buttonText: "Consultar",
            buttonTarget: "/contacto",
          }),
        ]}
      />,
    );
    expect(screen.getByRole("heading", { level: 2, name: "Cumpleaños" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Consultar" })).toHaveAttribute("href", "/contacto");
    expect(screen.getByText("todo").tagName).toBe("STRONG");
  });

  it("preguntas: muestra la sección elegida, por su identificador o por su clave del sistema", () => {
    const section = {
      id: "S1",
      systemKey: "account",
      name: "Cuenta",
      visible: true,
      entries: [
        { id: "e1", source: "system" as const, systemKey: "a.one", question: "¿Cómo entro?", answer: "Con **Google**", visible: true },
      ],
    };
    const { unmount } = render(
      <PageBlocks media={media} context={context({ faq: [section] })} blocks={[block("faq", { heading: "Ayuda", sectionRef: "system:account" })]} />,
    );
    expect(screen.getByText("¿Cómo entro?")).toBeInTheDocument();
    expect(screen.queryByRole("searchbox")).toBeNull();
    unmount();
    render(<PageBlocks media={media} context={context({ faq: [section] })} blocks={[block("faq", { heading: "", sectionRef: "S1" })]} />);
    expect(screen.getByText("¿Cómo entro?")).toBeInTheDocument();
  });

  it("preguntas: una sección que no existe (o sin contexto) no dibuja nada", () => {
    const { container } = render(
      <PageBlocks media={media} context={context()} blocks={[block("faq", { heading: "Ayuda", sectionRef: "system:inexistente" })]} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("contacto: dirección, cómo llegar, teléfono, WhatsApp, email, redes y horarios, según lo pedido", () => {
    render(
      <PageBlocks media={media} context={context()} blocks={[block("contact", { heading: "Dónde estamos", showHours: true, showSocial: true })]} />,
    );
    expect(screen.getByText("Calle 1")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Cómo llegar" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "11 5555-0000" })).toHaveAttribute("href", "tel:1155550000");
    expect(screen.getByRole("link", { name: "Escribinos por WhatsApp" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Instagram" })).toBeInTheDocument();
    expect(screen.getByText("10:00 a 20:00", { exact: false })).toBeInTheDocument();
  });

  it("contacto: sin horarios ni redes cuando se apagan", () => {
    render(
      <PageBlocks media={media} context={context()} blocks={[block("contact", { heading: "Contacto", showHours: false, showSocial: false })]} />,
    );
    expect(screen.queryByText("Horarios")).toBeNull();
    expect(screen.queryByRole("link", { name: "Instagram" })).toBeNull();
  });

  it("reserva: usa la dirección de la configuración y sin ella el bloque no existe", () => {
    const data = { heading: "¿Vamos?", text: "Reservá tu lugar", buttonText: "Reservar ahora" };
    const { unmount } = render(<PageBlocks media={media} context={context()} blocks={[block("booking", data)]} />);
    expect(screen.getByRole("link", { name: "Reservar ahora" })).toHaveAttribute("href", "/reservar");
    unmount();
    const { container } = render(<PageBlocks media={media} context={context({ bookingUrl: null })} blocks={[block("booking", data)]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("consulta: con el formulario habilitado lo muestra; sin él ofrece teléfono y WhatsApp; sin nada, no muestra el bloque", () => {
    const data = { heading: "Escribinos", intro: "Te respondemos pronto" };
    const { unmount } = render(
      <PageBlocks media={media} context={context({ inquiryForm: <form aria-label="Consulta" /> })} blocks={[block("inquiry", data)]} />,
    );
    expect(screen.getByRole("form", { name: "Consulta" })).toBeInTheDocument();
    unmount();

    const fallback = render(<PageBlocks media={media} context={context()} blocks={[block("inquiry", data)]} />);
    expect(screen.queryByRole("form")).toBeNull();
    expect(screen.getByRole("link", { name: "11 5555-0000" })).toBeInTheDocument();
    fallback.unmount();

    const none = context();
    const { container } = render(
      <PageBlocks
        media={media}
        context={{ ...none, whatsappUrl: null, contact: { ...none.contact, phone: "" } }}
        blocks={[block("inquiry", data)]}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});

describe("PageBlocks: bloques del catálogo (etapa 3, CA7)", () => {
  it("precios y packs: las tarjetas con su precio y el aviso del IVA; sin tarjetas, nada", () => {
    const products = block("products", { heading: "Precios", productIds: [], priceDisplay: "from", locationId: null, buttonText: "", buttonTarget: "" });
    const { container, rerender } = render(
      <PageBlocks
        media={media}
        blocks={[products]}
        context={context({
          catalog: {
            [products.id]: {
              kind: "products",
              cards: [
                { name: "Cumple Jump", shortDescription: null, image: null, priceText: "Desde $ 22.000", detail: null, otherText: null },
              ],
            },
          },
        })}
      />,
    );
    expect(screen.getByRole("heading", { name: "Cumple Jump" })).toBeInTheDocument();
    expect(screen.getByText("Desde $ 22.000")).toBeInTheDocument();
    expect(screen.getByText("Precios finales con IVA incluido.")).toBeInTheDocument();
    rerender(
      <PageBlocks media={media} blocks={[products]} context={context({ catalog: { [products.id]: { kind: "products", cards: [] } } })} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("promociones: etiqueta, nombre y cuándo valen; sin ninguna, el bloque no se muestra", () => {
    const promos = block("promotions", { heading: "Promos", intro: "", locationId: null, buttonText: "", buttonTarget: "" });
    const { container, rerender } = render(
      <PageBlocks
        media={media}
        blocks={[promos]}
        context={context({
          catalog: {
            [promos.id]: {
              kind: "promotions",
              cards: [{ label: "2x1", name: "2x1 de semana", description: null, image: null, windowText: "Lunes a viernes · de 10 a 15" }],
            },
          },
        })}
      />,
    );
    expect(screen.getByText("2x1")).toBeInTheDocument();
    expect(screen.getByText("Lunes a viernes · de 10 a 15")).toBeInTheDocument();
    rerender(<PageBlocks media={media} blocks={[promos]} context={context()} />);
    expect(container).toBeEmptyDOMElement();
  });
});
