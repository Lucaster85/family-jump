import { describe, expect, it } from "vitest";
import { DEFAULT_BRAND, contrastRatio, readableOn, themeCss } from "./theme";

describe("tema de marca", () => {
  it("elige texto blanco sobre fondos oscuros y oscuro sobre fondos claros", () => {
    expect(readableOn("#1e40af")).toBe("#ffffff");
    expect(readableOn("#facc15")).toBe("#18181b");
  });

  it("el color de marca por defecto tiene contraste suficiente (AA) con su texto", () => {
    expect(contrastRatio(DEFAULT_BRAND.primary, "#ffffff")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(DEFAULT_BRAND.secondary, "#ffffff")).toBeGreaterThanOrEqual(4.5);
  });

  it("genera las variables de CSS con los colores pedidos", () => {
    const css = themeCss({ primary: "#e11d48", secondary: "#0ea5e9" });
    expect(css).toContain("--brand-primary:#e11d48");
    expect(css).toContain("--brand-secondary:#0ea5e9");
    expect(css).toContain("--brand-primary-foreground:#ffffff");
  });

  it("un color inválido cae al de por defecto (no se inyecta CSS arbitrario)", () => {
    const css = themeCss({ primary: "red;} body{display:none", secondary: "azul" });
    expect(css).toContain(`--brand-primary:${DEFAULT_BRAND.primary}`);
    expect(css).toContain(`--brand-secondary:${DEFAULT_BRAND.secondary}`);
    expect(css).not.toContain("display:none");
  });
});
