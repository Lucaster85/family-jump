import { describe, expect, it } from "vitest";
import { ID_LENGTH, isId, newId } from "./ids";

describe("ids", () => {
  it("genera ULID de 26 caracteres válidos", () => {
    const id = newId();
    expect(id).toHaveLength(ID_LENGTH);
    expect(isId(id)).toBe(true);
  });

  it("no repite identificadores", () => {
    const ids = new Set(Array.from({ length: 1000 }, () => newId()));
    expect(ids.size).toBe(1000);
  });

  it("se ordenan por fecha de creación", () => {
    const older = newId(Date.UTC(2026, 0, 1));
    const newer = newId(Date.UTC(2026, 0, 2));
    expect(older < newer).toBe(true);
  });

  it("rechaza lo que no es un ULID", () => {
    expect(isId("")).toBe(false);
    expect(isId("abc")).toBe(false);
    expect(isId("0".repeat(25))).toBe(false);
    expect(isId("I".repeat(26))).toBe(false);
    expect(isId(123)).toBe(false);
    expect(isId(null)).toBe(false);
  });
});
