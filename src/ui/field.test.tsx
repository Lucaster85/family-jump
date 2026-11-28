// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { TextField } from "./text-field";

afterEach(cleanup);

describe("campo con etiqueta y error", () => {
  it("ata la etiqueta al control", () => {
    render(<TextField id="nombre" label="Nombre" />);
    expect(screen.getByLabelText("Nombre").tagName).toBe("INPUT");
  });

  it("muestra el error, lo anuncia y marca el control como inválido", () => {
    render(<TextField id="nombre" label="Nombre" error="Es obligatorio" />);
    const input = screen.getByLabelText("Nombre");
    expect(screen.getByRole("alert")).toHaveTextContent("Es obligatorio");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute("aria-describedby", "nombre-error");
  });

  it("muestra la ayuda cuando no hay error, y el error la reemplaza", () => {
    const { rerender } = render(<TextField id="nombre" label="Nombre" hint="Como en el DNI" />);
    expect(screen.getByText("Como en el DNI")).toBeTruthy();
    expect(screen.getByLabelText("Nombre")).toHaveAttribute("aria-describedby", "nombre-hint");
    rerender(<TextField id="nombre" label="Nombre" hint="Como en el DNI" error="Falta" />);
    expect(screen.queryByText("Como en el DNI")).toBeNull();
  });

  it("marca los obligatorios", () => {
    render(<TextField id="nombre" label="Nombre" required />);
    expect(screen.getByLabelText(/Nombre/)).toBeRequired();
  });
});
