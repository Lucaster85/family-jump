// @vitest-environment jsdom
import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LiveStatus, updatedText } from "./live-status";
import { OccupancyBar } from "./occupancy-bar";
import { backoffDelay, useLiveQuery } from "./use-live-query";

// La pieza única en vivo (`02`, 5.d; etapa 4, RS5) y la barra de ocupación (A16).
afterEach(cleanup);

function setVisibility(state: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
  document.dispatchEvent(new Event("visibilitychange"));
}

describe("useLiveQuery", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setVisibility("visible");
  });
  afterEach(() => vi.useRealTimers());

  it("pide el estado completo al empezar y después cada 10 s", async () => {
    let n = 0;
    const fetcher = vi.fn(async () => ({ version: ++n }));
    const { result } = renderHook(() => useLiveQuery(fetcher, { key: "dia" }));
    await act(async () => {});
    expect(result.current.data).toEqual({ version: 1 });
    expect(result.current.offline).toBe(false);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(result.current.data).toEqual({ version: 2 });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("si falla, avisa y reintenta con espera creciente (1, 2, 4… hasta 30 s)", async () => {
    expect([1, 2, 3, 4, 5, 6, 9].map(backoffDelay)).toEqual([
      1_000, 2_000, 4_000, 8_000, 16_000, 30_000, 30_000,
    ]);
    let fail = true;
    const fetcher = vi.fn(async () => {
      if (fail) throw new Error("sin red");
      return { ok: 1 };
    });
    const { result } = renderHook(() => useLiveQuery(fetcher, { key: "x" }));
    await act(async () => {});
    expect(result.current.offline).toBe(true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_999);
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
    fail = false;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(result.current).toMatchObject({ offline: false, data: { ok: 1 } });
  });

  it("con la pestaña oculta no consulta; al volver a verla, consulta enseguida", async () => {
    const fetcher = vi.fn(async () => ({ ok: true }));
    renderHook(() => useLiveQuery(fetcher, { key: "x" }));
    await act(async () => {});
    expect(fetcher).toHaveBeenCalledTimes(1);
    act(() => setVisibility("hidden"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
    await act(async () => setVisibility("visible"));
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("cuando vuelve la conexión, consulta enseguida", async () => {
    const fetcher = vi.fn(async () => ({ ok: true }));
    renderHook(() => useLiveQuery(fetcher, { key: "x" }));
    await act(async () => {});
    await act(async () => {
      window.dispatchEvent(new Event("online"));
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("un `null` cuenta como falla (el servidor no respondió bien)", async () => {
    const { result } = renderHook(() => useLiveQuery(async () => null, { key: "x" }));
    await act(async () => {});
    expect(result.current.offline).toBe(true);
  });
});

describe("LiveStatus", () => {
  it("dice cuándo se actualizó y, sin conexión, lo avisa", () => {
    expect(updatedText(null, 0)).toBe("Cargando…");
    expect(updatedText(1_000, 6_000)).toBe("Actualizado hace 5 s");
    expect(updatedText(0, 130_000)).toBe("Actualizado hace 2 min");
    render(<LiveStatus updatedAt={Date.now()} offline />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Sin conexión: lo que ves puede estar viejo",
    );
  });
});

describe("OccupancyBar", () => {
  it("muestra «42 de 60» con el color de su estado y la parte bloqueada", () => {
    const { rerender } = render(<OccupancyBar occupied={42} capacity={60} status="free" />);
    expect(screen.getByText("42 de 60")).toBeInTheDocument();
    const meter = screen.getByRole("meter");
    expect(meter).toHaveAttribute("data-status", "free");
    expect(meter.firstElementChild).toHaveClass("bg-emerald-600");
    for (const [status, color] of [
      ["almost_full", "bg-orange-500"],
      ["full", "bg-red-600"],
      ["blocked", "bg-slate-400"],
    ] as const) {
      rerender(<OccupancyBar occupied={42} capacity={60} status={status} blocked={10} />);
      expect(screen.getByRole("meter").firstElementChild).toHaveClass(color);
      expect(screen.getByRole("meter").children).toHaveLength(2);
    }
    expect(screen.getByRole("meter")).toHaveAccessibleName("42 de 60 · Bloqueado");
  });
});
