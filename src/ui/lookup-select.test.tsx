// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LookupSelect } from "./lookup-select";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function stubFetch(items: { id: string; name: string; code?: string }[], ok = true) {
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

  it("ofrece solo los elementos de los códigos pedidos y no los excluidos", async () => {
    stubFetch([
      { id: "p1", name: "Medias", code: "resale" },
      { id: "p2", name: "Cumple Jump", code: "event_package" },
      { id: "p3", name: "Salto 1 hora", code: "timed_service" },
      { id: "p4", name: "Combo merienda", code: "combo" },
    ]);
    render(
      <LookupSelect
        id="opcion"
        label="Producto"
        lookupKey="products"
        codes={["resale", "timed_service", "combo"]}
        excludeIds={["p4"]}
        value={null}
        onChange={() => {}}
      />,
    );
    await userEvent.click(screen.getByLabelText("Producto"));
    await screen.findByRole("button", { name: "Medias" });
    expect(screen.getByRole("button", { name: "Salto 1 hora" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cumple Jump" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Combo merienda" })).toBeNull();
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

describe("selector con búsqueda propia (K20)", () => {
  it("usa la función de búsqueda en vez del lookup y muestra el dato para reconocerlo", async () => {
    const fetchMock = stubFetch([]);
    const search = vi.fn(async () => [{ id: "c1", name: "Ana Pérez", detail: "30123456" }]);
    const onChange = vi.fn();
    render(
      <LookupSelect id="cli" label="Cliente" search={search} value={null} onChange={onChange} />,
    );

    await userEvent.click(screen.getByLabelText("Cliente"));
    expect(await screen.findByText("30123456")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Ana Pérez/ }));

    expect(search).toHaveBeenCalledWith("", 20);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(onChange).toHaveBeenCalledWith("c1", {
      id: "c1",
      name: "Ana Pérez",
      detail: "30123456",
    });
  });

  it("si la búsqueda falla, ofrece reintentar", async () => {
    const search = vi.fn(async () => null);
    render(
      <LookupSelect id="cli" label="Cliente" search={search} value={null} onChange={() => {}} />,
    );
    await userEvent.click(screen.getByLabelText("Cliente"));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: /reintentar|Probar de nuevo/i }),
      ).toBeInTheDocument(),
    );
  });
});
