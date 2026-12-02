import { describe, expect, it } from "vitest";
import { marketingText } from "./marketing-text";

describe("textos del opt-in", () => {
  it("llevan el nombre del negocio y el canal", () => {
    expect(marketingText("email", "Salto Alto")).toBe(
      "Quiero recibir novedades y promociones de Salto Alto por email",
    );
    expect(marketingText("whatsapp", "Salto Alto")).toContain("por WhatsApp");
  });
});
