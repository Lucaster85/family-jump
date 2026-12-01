import { describe, expect, it } from "vitest";
import { swap } from "./faq-store";

describe("swap", () => {
  it("mueve una posición hacia arriba o hacia abajo", () => {
    expect(swap(["a", "b", "c"], "b", "up")).toEqual(["b", "a", "c"]);
    expect(swap(["a", "b", "c"], "b", "down")).toEqual(["a", "c", "b"]);
  });
  it("no mueve más allá de los bordes ni lo que no existe", () => {
    expect(swap(["a", "b"], "a", "up")).toBeNull();
    expect(swap(["a", "b"], "b", "down")).toBeNull();
    expect(swap(["a", "b"], "z", "up")).toBeNull();
  });
});
