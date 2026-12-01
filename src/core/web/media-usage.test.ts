import { describe, expect, it } from "vitest";
import type { DbExecutor } from "../db/client";
import { findMediaUsage, type MediaUsageCheck } from "./media-usage";

const db = {} as DbExecutor;

describe("findMediaUsage", () => {
  it("sin chequeos o sin usos, el medio no está en uso", async () => {
    expect(await findMediaUsage(db, "m1", [])).toEqual([]);
    const none: MediaUsageCheck = async () => [];
    expect(await findMediaUsage(db, "m1", [none, none])).toEqual([]);
  });
  it("junta lo que reporta cada chequeo", async () => {
    const pages: MediaUsageCheck = async (_, id) => (id === "m1" ? ["Página Inicio"] : []);
    const banners: MediaUsageCheck = async () => ["Banner de verano"];
    expect(await findMediaUsage(db, "m1", [pages, banners])).toEqual([
      "Página Inicio",
      "Banner de verano",
    ]);
    expect(await findMediaUsage(db, "m2", [pages, banners])).toEqual(["Banner de verano"]);
  });
});
