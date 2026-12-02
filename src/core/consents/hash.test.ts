import { describe, expect, it } from "vitest";
import { canonicalJson, signatureHash, type SignatureHashInput } from "./hash";

const input: SignatureHashInput = {
  documentKind: "jump_waiver",
  versionId: "01M8T0T300PVZQ0E55CVRQHRZ2",
  versionNumber: 3,
  versionContentHash: "a".repeat(64),
  signer: { firstName: "Ana", lastName: "Pérez", documentType: "dni", documentNumber: "30123456" },
  participants: [
    { id: "02B", firstName: "Tomás", lastName: "Pérez", birthDate: "2021-03-10" },
    { id: "01A", firstName: "Valentina", lastName: "Pérez", birthDate: "2019-12-02" },
  ],
  anonymousCount: 0,
  bookingId: null,
  organizationId: null,
  channel: "web",
  signedAt: new Date("2026-12-01T15:30:00.123Z"),
  signatureImageSha256: "b".repeat(64),
};

describe("huella de la firma", () => {
  it("el JSON canónico ordena las claves y no deja espacios", () => {
    expect(canonicalJson({ b: 1, a: { d: [2, { f: 1, e: 0 }], c: null } })).toBe(
      '{"a":{"c":null,"d":[2,{"e":0,"f":1}]},"b":1}',
    );
  });

  it("es estable: el mismo caso da siempre la misma huella, sin importar el orden de los chicos", () => {
    const expected = signatureHash(input);
    expect(expected).toMatch(/^[0-9a-f]{64}$/);
    expect(signatureHash({ ...input, participants: [...input.participants].reverse() })).toBe(
      expected,
    );
    // Caso fijo: si cambia el armado de la huella, esta prueba avisa.
    expect(expected).toBe("d5e378437639bcd77953f532273cba604410a1577f4f5d41cf24fed8948679ea");
  });

  it("cambia si cambia cualquier dato firmado", () => {
    const base = signatureHash(input);
    expect(signatureHash({ ...input, versionNumber: 4 })).not.toBe(base);
    expect(
      signatureHash({ ...input, signer: { ...input.signer, documentNumber: "30123457" } }),
    ).not.toBe(base);
    expect(signatureHash({ ...input, signedAt: new Date("2026-12-01T15:30:00.124Z") })).not.toBe(
      base,
    );
    expect(signatureHash({ ...input, participants: input.participants.slice(1) })).not.toBe(base);
  });
});
