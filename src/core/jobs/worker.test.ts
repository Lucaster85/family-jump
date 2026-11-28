import { describe, expect, it } from "vitest";
import { RETRY_DELAYS_MS, retryDelayMs } from "./worker";

describe("espera entre reintentos", () => {
  it("crece: 1 min, 5 min, 15 min, 1 h, 6 h", () => {
    expect(RETRY_DELAYS_MS).toEqual([60_000, 300_000, 900_000, 3_600_000, 21_600_000]);
    expect([1, 2, 3, 4, 5].map(retryDelayMs)).toEqual(RETRY_DELAYS_MS);
  });

  it("no se pasa de la última espera", () => {
    expect(retryDelayMs(9)).toBe(21_600_000);
  });
});
