import { describe, expect, it } from "vitest";
import { createSigningPass, verifySigningPass } from "./tablet-pass";

const secret = "una-clave-de-prueba-de-al-menos-32-caracteres!!";
const now = new Date("2026-12-01T15:00:00Z");
const data = {
  customerId: "C".repeat(26),
  participantIds: ["P".repeat(26)],
  versionId: "V".repeat(26),
  deviceId: "D".repeat(26),
  startedBy: "S".repeat(26),
};

describe("pase de firma de la tablet", () => {
  it("vale en su puesto antes de vencer", () => {
    const { token, pass } = createSigningPass(secret, data, now);
    expect(verifySigningPass(secret, token, data.deviceId, now)).toEqual(pass);
    expect(pass.exp - now.getTime()).toBe(15 * 60_000);
  });

  it("no vale vencido, en otro puesto, sin puesto, alterado o con otra clave", () => {
    const { token } = createSigningPass(secret, data, now);
    const later = new Date(now.getTime() + 15 * 60_000);
    expect(verifySigningPass(secret, token, data.deviceId, later)).toBeNull();
    expect(verifySigningPass(secret, token, "X".repeat(26), now)).toBeNull();
    expect(verifySigningPass(secret, token, null, now)).toBeNull();
    const [body, sig] = token.split(".");
    const tampered = Buffer.from(
      JSON.stringify({
        ...JSON.parse(Buffer.from(body, "base64url").toString()),
        customerId: "Z".repeat(26),
      }),
    ).toString("base64url");
    expect(verifySigningPass(secret, `${tampered}.${sig}`, data.deviceId, now)).toBeNull();
    expect(verifySigningPass(`${secret}-otra`, token, data.deviceId, now)).toBeNull();
    expect(verifySigningPass(secret, undefined, data.deviceId, now)).toBeNull();
  });

  it("cada pase tiene su propio identificador", () => {
    const a = createSigningPass(secret, data, now).pass.jti;
    const b = createSigningPass(secret, data, now).pass.jti;
    expect(a).not.toBe(b);
  });
});
