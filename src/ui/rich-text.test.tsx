// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { RichText } from "./rich-text";

afterEach(cleanup);

describe("RichText", () => {
  it("dibuja negrita, listas y links seguros", () => {
    const { container } = render(
      <RichText>{"Hola **mundo**\n\n- uno\n- dos\n\n[Ir](https://ejemplo.com)"}</RichText>,
    );
    expect(container.querySelector("strong")?.textContent).toBe("mundo");
    expect(container.querySelectorAll("li")).toHaveLength(2);
    const link = screen.getByRole("link", { name: "Ir" });
    expect(link).toHaveAttribute("href", "https://ejemplo.com/");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("nunca dibuja HTML: el texto con etiquetas se muestra como texto", () => {
    const { container } = render(
      <RichText>
        {'<script>alert(1)</script><img src=x onerror="alert(1)"><b>negrita html</b>'}
      </RichText>,
    );
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("b")).toBeNull();
  });

  it("descarta los links peligrosos y deja solo el texto", () => {
    const { container } = render(
      <RichText>
        {"[clic](javascript:alert(1)) y [otro](data:text/html,x) y [bien](/reservar)"}
      </RichText>,
    );
    const hrefs = [...container.querySelectorAll("a")].map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(["/reservar"]);
    expect(container.textContent).toContain("clic");
  });

  it("los títulos y las imágenes de Markdown no pasan: quedan como texto", () => {
    const { container } = render(
      <RichText>{"# Título\n\n![foto](https://ejemplo.com/a.png)"}</RichText>,
    );
    expect(container.querySelector("h1")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toContain("Título");
  });
});
