import { describe, expect, it } from "vitest";
import { coverageOf, minimumVersion, needsSignature, type CoverageSignature } from "./coverage";

const now = new Date("2026-12-01T15:00:00Z");
const days = (n: number) => new Date(now.getTime() + n * 86_400_000);
const sig = (versionNumber: number, over: Partial<CoverageSignature> = {}): CoverageSignature => ({
  versionNumber,
  signedAt: days(-10),
  expiresAt: days(355),
  bookingId: null,
  ...over,
});
const v = (versionNumber: number, requiresResign: boolean) => ({ versionNumber, requiresResign });

describe("regla de cobertura", () => {
  it("sin ninguna versión publicada, no se pide nada", () => {
    expect(coverageOf({ versions: [], signatures: [], now })).toEqual({ status: "not_required" });
  });

  it("sin firmas, falta firmar", () => {
    expect(coverageOf({ versions: [v(1, true)], signatures: [], now }).status).toBe("missing");
  });

  it("una corrección menor no pide volver a firmar", () => {
    const versions = [v(1, true), v(2, false)];
    expect(minimumVersion(versions)).toBe(1);
    expect(coverageOf({ versions, signatures: [sig(1)], now })).toEqual({
      status: "covered",
      validUntil: days(355),
    });
  });

  it("una versión que exige volver a firmar deja vieja la firma anterior", () => {
    const versions = [v(1, true), v(2, false), v(3, true)];
    expect(coverageOf({ versions, signatures: [sig(1), sig(2)], now }).status).toBe("outdated");
    expect(coverageOf({ versions, signatures: [sig(1), sig(3)], now }).status).toBe("covered");
  });

  it("una firma vencida de la versión vigente queda vencida, con su fecha", () => {
    const result = coverageOf({
      versions: [v(1, true)],
      signatures: [sig(1, { expiresAt: days(-1) })],
      now,
    });
    expect(result).toEqual({ status: "expired", expiredAt: days(-1) });
    expect(needsSignature(result)).toBe(true);
  });

  it("sin vencimiento, vale hasta un texto nuevo; entre varias, la que más dura", () => {
    expect(
      coverageOf({ versions: [v(1, true)], signatures: [sig(1, { expiresAt: null })], now }),
    ).toEqual({ status: "covered", validUntil: null });
    expect(
      coverageOf({
        versions: [v(1, true)],
        signatures: [sig(1, { expiresAt: days(10) }), sig(1, { expiresAt: days(200) })],
        now,
      }),
    ).toEqual({ status: "covered", validUntil: days(200) });
  });

  it("una firma de una reserva solo cubre esa reserva", () => {
    const versions = [v(1, true)];
    const group = sig(1, { bookingId: "R1" });
    expect(coverageOf({ versions, signatures: [group], now }).status).toBe("missing");
    expect(coverageOf({ versions, signatures: [group], now, bookingId: "R2" }).status).toBe(
      "missing",
    );
    expect(coverageOf({ versions, signatures: [group], now, bookingId: "R1" }).status).toBe(
      "covered",
    );
    // Una firma común (sin reserva) cubre también una reserva.
    expect(coverageOf({ versions, signatures: [sig(1)], now, bookingId: "R1" }).status).toBe(
      "covered",
    );
  });

  it("vence exactamente en su instante", () => {
    const result = coverageOf({
      versions: [v(1, true)],
      signatures: [sig(1, { expiresAt: now })],
      now,
    });
    expect(result.status).toBe("expired");
  });
});
