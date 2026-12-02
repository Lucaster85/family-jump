import { describe, expect, it } from "vitest";
import { coverageBadge } from "./coverage-text";

const tz = "America/Argentina/Buenos_Aires";

describe("estado de la firma en pantalla", () => {
  it("muestra cada estado con su color", () => {
    expect(
      coverageBadge({ status: "covered", validUntil: new Date("2027-12-01T15:00:00Z") }, tz),
    ).toEqual({
      text: "Firmado hasta el 01/12/2027",
      tone: "success",
    });
    expect(coverageBadge({ status: "covered", validUntil: null }, tz)?.text).toBe("Firmado");
    expect(coverageBadge({ status: "outdated" }, tz)?.tone).toBe("warning");
    expect(
      coverageBadge({ status: "expired", expiredAt: new Date("2026-11-30T15:00:00Z") }, tz)?.text,
    ).toBe("Se venció el 30/11/2026");
    expect(coverageBadge({ status: "missing" }, tz)).toEqual({
      text: "Falta firmar",
      tone: "danger",
    });
    expect(coverageBadge({ status: "not_required" }, tz)).toBeNull();
  });
});
