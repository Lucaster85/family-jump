// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { QrCode } from "./qr-code";

afterEach(cleanup);

describe("QrCode", () => {
  it("dibuja un SVG con el contenido pedido", async () => {
    render(<QrCode value="otpauth://totp/Prueba:ana@ejemplo.com?secret=JBSWY3DPEHPK3PXP" />);
    const box = await waitFor(() => screen.getByTestId("qr-code"));
    expect(box.querySelector("svg")).not.toBeNull();
    expect(box.getAttribute("aria-label")).toBe("Código QR");
  });
});
