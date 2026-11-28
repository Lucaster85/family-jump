import { describe, expect, it } from "vitest";
import { isEmailEnabled } from "./index";

describe("isEmailEnabled", () => {
  it("es falso sin proveedor y verdadero con uno real", () => {
    expect(isEmailEnabled({ EMAIL_PROVIDER: "none" })).toBe(false);
    expect(isEmailEnabled({ EMAIL_PROVIDER: "resend" })).toBe(true);
  });
});
