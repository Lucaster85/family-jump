// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PinPad } from "./pin-pad";

afterEach(cleanup);

const press = async (digits: string) => {
  for (const digit of digits) await userEvent.click(screen.getByRole("button", { name: digit }));
};

describe("teclado de PIN", () => {
  it("no deja ingresar hasta llegar al mínimo de dígitos", async () => {
    const onSubmit = vi.fn();
    render(<PinPad onSubmit={onSubmit} />);
    const submit = screen.getByRole("button", { name: "Ingresar" });
    expect(submit).toBeDisabled();
    await press("123");
    expect(submit).toBeDisabled();
    await press("4");
    expect(submit).toBeEnabled();
  });

  it("entrega el PIN completo y borra lo escrito", async () => {
    const onSubmit = vi.fn();
    render(<PinPad onSubmit={onSubmit} />);
    await press("2468");
    await userEvent.click(screen.getByRole("button", { name: "Ingresar" }));
    expect(onSubmit).toHaveBeenCalledWith("2468");
    expect(screen.getByRole("status")).toHaveAttribute("aria-label", "0 de 6 dígitos");
  });

  it("no acepta más dígitos que el máximo", async () => {
    render(<PinPad onSubmit={() => {}} maxLength={6} />);
    await press("12345678");
    expect(screen.getByRole("status")).toHaveAttribute("aria-label", "6 de 6 dígitos");
  });

  it("borra el último dígito", async () => {
    render(<PinPad onSubmit={() => {}} />);
    await press("123");
    await userEvent.click(screen.getByRole("button", { name: "Borrar" }));
    expect(screen.getByRole("status")).toHaveAttribute("aria-label", "2 de 6 dígitos");
  });

  it("muestra el error y no envía nada con el teclado deshabilitado", async () => {
    const onSubmit = vi.fn();
    render(<PinPad onSubmit={onSubmit} error="PIN incorrecto" disabled />);
    expect(screen.getByRole("alert")).toHaveTextContent("PIN incorrecto");
    expect(screen.getByRole("button", { name: "1" })).toBeDisabled();
  });
});
