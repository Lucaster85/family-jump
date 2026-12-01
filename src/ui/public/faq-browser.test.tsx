// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import type { FaqSection } from "@/core/web/faq-view";
import { FaqBrowser } from "./faq-browser";

afterEach(cleanup);

const sections: FaqSection[] = [
  {
    id: "s1",
    systemKey: null,
    name: "Reservar",
    visible: true,
    entries: [
      { id: "e1", source: "local", systemKey: null, question: "¿Cómo reservo?", answer: "Desde la **web**.", visible: true },
      { id: "e2", source: "local", systemKey: null, question: "¿Puedo reprogramar?", answer: "Sí, hasta el día anterior.", visible: true },
    ],
  },
  {
    id: "s2",
    systemKey: null,
    name: "Pagos",
    visible: true,
    entries: [
      { id: "e3", source: "local", systemKey: null, question: "¿Qué medios de pago hay?", answer: "Tarjeta y transferencia.", visible: true },
    ],
  },
];

describe("FaqBrowser", () => {
  it("muestra las secciones y las preguntas", () => {
    render(<FaqBrowser sections={sections} />);
    expect(screen.getByRole("heading", { name: "Reservar" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Pagos" })).toBeInTheDocument();
    expect(screen.getByText("¿Cómo reservo?")).toBeInTheDocument();
  });

  it("el buscador ignora acentos y mayúsculas y busca en la respuesta", async () => {
    render(<FaqBrowser sections={sections} />);
    await userEvent.type(screen.getByRole("searchbox"), "DIA anterior");
    expect(screen.getByText("¿Puedo reprogramar?")).toBeInTheDocument();
    expect(screen.queryByText("¿Cómo reservo?")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Pagos" })).toBeNull();
  });

  it("sin resultados lo dice", async () => {
    render(<FaqBrowser sections={sections} />);
    await userEvent.type(screen.getByRole("searchbox"), "zzzz");
    expect(screen.getByText("No encontramos nada")).toBeInTheDocument();
  });
});
