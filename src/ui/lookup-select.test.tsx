// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LookupSelect } from "./lookup-select";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function stubFetch(items: { id: string; name: string }[], ok = true) {
  const fetchMock = vi.fn(async () => ({ ok, json: async () => ({ items }) }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("selector con datos de un lookup", () => {
  it("consulta el lookup indicado y permite elegir", async () => {
    const fetchMock = stubFetch([
      { id: "r1", name: "Encargado" },
      { id: "r2", name: "Recepción" },
    ]);
    const onChange = vi.fn();
    render(
      <LookupSelect id="rol" label="Rol" lookupKey="roles" value={null} onChange={onChange} />,
    );

    await userEvent.click(screen.getByLabelText("Rol"));
    await userEvent.click(await screen.findByRole("button", { name: "Recepción" }));

    expect(fetchMock).toHaveBeenCalled();
    const [url] = fetchMock.mock.calls[0] as unknown as [string];
    expect(url).toContain("/api/lookups/roles?");
    expect(onChange).toHaveBeenCalledWith("r2", { id: "r2", name: "Recepción" });
  });

  it("muestra el nombre de la selección inicial", () => {
    render(
      <LookupSelect
        id="rol"
        label="Rol"
        lookupKey="roles"
        value="r1"
        initialLabel="Encargado"
        onChange={() => {}}
      />,
    );
    expect(screen.getByLabelText("Rol")).toHaveTextContent("Encargado");
  });

  it("muestra un estado vacío si no hay resultados", async () => {
    stubFetch([]);
    render(
      <LookupSelect id="rol" label="Rol" lookupKey="roles" value={null} onChange={() => {}} />,
    );
    await userEvent.click(screen.getByLabelText("Rol"));
    expect(await screen.findByText("Sin resultados")).toBeTruthy();
  });

  it("muestra el error sin detalles técnicos y deja reintentar", async () => {
    stubFetch([], false);
    render(
      <LookupSelect id="rol" label="Rol" lookupKey="roles" value={null} onChange={() => {}} />,
    );
    await userEvent.click(screen.getByLabelText("Rol"));
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("No pudimos cargar esto"),
    );
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeTruthy();
  });
});
