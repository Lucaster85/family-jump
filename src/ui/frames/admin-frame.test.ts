import { describe, expect, it } from "vitest";
import { splitNavItems } from "./admin-frame";

describe("menú del sistema interno", () => {
  it("hasta cinco secciones entran en la barra inferior sin menú Más", () => {
    expect(splitNavItems([1, 2, 3, 4, 5])).toEqual({ primary: [1, 2, 3, 4, 5], more: [] });
    expect(splitNavItems([1, 2])).toEqual({ primary: [1, 2], more: [] });
  });

  it("con más de cinco, dejan cuatro en la barra y el resto va a Más", () => {
    expect(splitNavItems([1, 2, 3, 4, 5, 6, 7])).toEqual({
      primary: [1, 2, 3, 4],
      more: [5, 6, 7],
    });
  });
});
