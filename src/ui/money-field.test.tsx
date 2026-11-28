// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { MoneyField } from "./money-field";

afterEach(cleanup);

function Harness() {
  const [value, setValue] = React.useState("");
  return (
    <>
      <MoneyField id="monto" label="Monto" value={value} onChange={setValue} />
      <output data-testid="value">{value}</output>
    </>
  );
}

describe("campo de monto", () => {
  it("acepta coma decimal y la guarda con punto", async () => {
    render(<Harness />);
    await userEvent.type(screen.getByLabelText("Monto"), "1500,5");
    expect(screen.getByTestId("value")).toHaveTextContent("1500.5");
  });

  it("al salir del campo muestra dos decimales", async () => {
    render(<Harness />);
    await userEvent.type(screen.getByLabelText("Monto"), "1500,5");
    await userEvent.tab();
    expect(screen.getByTestId("value")).toHaveTextContent("1500.50");
  });

  it("avisa si lo escrito no es un monto y no pisa el valor", async () => {
    render(<Harness />);
    await userEvent.type(screen.getByLabelText("Monto"), "12a");
    expect(screen.getByRole("alert")).toHaveTextContent("monto válido");
    expect(screen.getByTestId("value")).toHaveTextContent("12");
  });
});
