// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { moveItem, ReorderButtons } from "./reorder-buttons";

afterEach(cleanup);

describe("ReorderButtons", () => {
  it("tiene nombres accesibles con el nombre del elemento y avisa hacia dónde mover", async () => {
    const onMove = vi.fn();
    render(<ReorderButtons name="Entradas" index={1} count={3} onMove={onMove} />);
    await userEvent.click(screen.getByRole("button", { name: "Subir Entradas" }));
    await userEvent.click(screen.getByRole("button", { name: "Bajar Entradas" }));
    expect(onMove.mock.calls).toEqual([["up"], ["down"]]);
  });

  it("en los extremos, el botón que no tiene adónde ir está deshabilitado", () => {
    const { rerender } = render(
      <ReorderButtons name="Primero" index={0} count={3} onMove={() => {}} />,
    );
    expect(screen.getByRole("button", { name: "Subir Primero" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Bajar Primero" })).toBeEnabled();
    rerender(<ReorderButtons name="Primero" index={2} count={3} onMove={() => {}} />);
    expect(screen.getByRole("button", { name: "Subir Primero" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Bajar Primero" })).toBeDisabled();
  });

  it("un elemento solo no se puede mover", () => {
    render(<ReorderButtons name="Único" index={0} count={1} onMove={() => {}} />);
    expect(screen.getByRole("button", { name: "Subir Único" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Bajar Único" })).toBeDisabled();
  });

  it("mientras se guarda, los dos están deshabilitados (evita el doble toque)", async () => {
    const onMove = vi.fn();
    render(<ReorderButtons name="Medias" index={1} count={3} disabled onMove={onMove} />);
    expect(screen.getByRole("button", { name: "Subir Medias" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Bajar Medias" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Subir Medias" }));
    expect(onMove).not.toHaveBeenCalled();
  });

  it("no envía el formulario que lo contiene", async () => {
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <ReorderButtons name="la foto 2" index={1} count={2} onMove={() => {}} />
      </form>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Subir la foto 2" }));
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe("moveItem", () => {
  it("intercambia el elemento con el de arriba o el de abajo, sin tocar la lista original", () => {
    const list = ["a", "b", "c"];
    expect(moveItem(list, 1, "up")).toEqual(["b", "a", "c"]);
    expect(moveItem(list, 1, "down")).toEqual(["a", "c", "b"]);
    expect(list).toEqual(["a", "b", "c"]);
  });

  it("en un extremo o fuera de la lista, la devuelve igual", () => {
    expect(moveItem(["a", "b"], 0, "up")).toEqual(["a", "b"]);
    expect(moveItem(["a", "b"], 1, "down")).toEqual(["a", "b"]);
    expect(moveItem(["a", "b"], 5, "up")).toEqual(["a", "b"]);
  });
});
