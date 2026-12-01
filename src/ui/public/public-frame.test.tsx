// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { PublicFrame, type PublicFrameData } from "../frames/public-frame";

afterEach(cleanup);

const base: PublicFrameData = {
  brandName: "Salto Alto",
  logoUrl: null,
  menu: [
    { label: "Inicio", href: "/" },
    { label: "Contacto", href: "/#contacto" },
  ],
  bookingUrl: null,
  whatsappUrl: null,
  banner: null,
  homeBanner: null,
  footer: {
    brandName: "Salto Alto",
    note: "",
    address: "Calle 1",
    directionsUrl: "https://www.google.com/maps/search/?api=1&query=Calle%201",
    phone: "11 5555-0000",
    email: "hola@ejemplo.com",
    whatsappUrl: null,
    hours: [{ days: "Lun a Vie", hours: "10:00 a 20:00" }],
    social: [],
    links: [],
    buttons: [],
  },
};

const show = (data: Partial<PublicFrameData> = {}) =>
  render(
    <PublicFrame data={{ ...base, ...data }}>
      <p>Contenido</p>
    </PublicFrame>,
  );

describe("marco de la web pública", () => {
  it("sin dirección de reserva no hay botón Reservar en ningún lado", () => {
    show();
    expect(screen.queryByRole("link", { name: "Reservar" })).toBeNull();
    expect(screen.getByText("Contenido")).toBeInTheDocument();
  });

  it("con dirección de reserva, el botón aparece en la cabecera", () => {
    show({ bookingUrl: "/reservar" });
    const links = screen.getAllByRole("link", { name: "Reservar" });
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) expect(link).toHaveAttribute("href", "/reservar");
  });

  it("el botón flotante de WhatsApp solo está si hay enlace", () => {
    const { unmount } = show();
    expect(screen.queryByRole("link", { name: "Escribinos por WhatsApp" })).toBeNull();
    unmount();
    show({ whatsappUrl: "https://wa.me/5491155550000" });
    expect(screen.getByRole("link", { name: "Escribinos por WhatsApp" })).toHaveAttribute(
      "href",
      "https://wa.me/5491155550000",
    );
  });

  it("el pie muestra dirección, horarios, teléfono y cómo llegar", () => {
    show();
    expect(screen.getByText("Calle 1")).toBeInTheDocument();
    expect(screen.getByText("10:00 a 20:00", { exact: false })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /11 5555-0000/ })).toHaveAttribute(
      "href",
      "tel:1155550000",
    );
    expect(screen.getByRole("link", { name: "Cómo llegar" })).toBeInTheDocument();
  });

  it("el menú del celular se abre y se cierra", async () => {
    show();
    const toggle = screen.getByRole("button", { name: "Abrir el menú" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(toggle);
    expect(screen.getByRole("button", { name: "Cerrar el menú" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "Abrir el menú" })).toBeInTheDocument();
  });

  it("el banner de todas las páginas se ve arriba, y sin banner no hay nada", () => {
    const { unmount } = show();
    expect(screen.queryByLabelText("Promoción")).toBeNull();
    unmount();
    show({
      banner: { text: "Promo de verano", buttonText: "", buttonHref: "", desktop: null, mobile: null },
    });
    expect(screen.getByLabelText("Promoción")).toBeInTheDocument();
    expect(screen.getByText("Promo de verano")).toBeInTheDocument();
  });

  it("el menú del pie muestra los enlaces que cargó el local", () => {
    show({
      footer: {
        ...base.footer,
        links: [
          { label: "Cumpleaños", href: "/cumples" },
          { label: "Cómo llegar", href: "/como-llegar" },
        ],
      },
    });
    const nav = screen.getByRole("navigation", { name: "Enlaces del pie" });
    expect(nav).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Cumpleaños" })).toHaveAttribute("href", "/cumples");
  });

  it("sin enlaces en el pie no hay menú del pie", () => {
    show();
    expect(screen.queryByRole("navigation", { name: "Enlaces del pie" })).toBeNull();
  });

  it("sin horarios cargados, el pie lo dice", () => {
    show({ footer: { ...base.footer, hours: [] } });
    expect(screen.getByText("Consultanos los horarios.")).toBeInTheDocument();
  });
});
