import { describe, expect, it } from "vitest";
import { EMAIL_TEMPLATES, escapeHtml, renderEmail, type EmailTemplateName } from "./templates";

const brand = { name: "Salto Alto", logoUrl: null };

describe("plantillas de email", () => {
  it("el código de verificación incluye el código, el nombre del negocio y el vencimiento", () => {
    const email = renderEmail("verification-code", { code: "123456", name: "Ana" }, brand);
    expect(email.subject).toContain("Salto Alto");
    expect(email.html).toContain("123456");
    expect(email.text).toContain("123456");
    expect(email.text).toContain("Hola Ana");
    expect(email.text).toContain("10 minutos");
  });

  it("la recuperación de contraseña incluye el enlace", () => {
    const url = "https://ejemplo.com/recuperar-clave?token=abc";
    const email = renderEmail("password-reset", { resetUrl: url }, brand);
    expect(email.html).toContain(url);
    expect(email.text).toContain(url);
    expect(email.subject).toContain("contraseña");
  });

  it("el email de prueba se arma sin datos", () => {
    const email = renderEmail("test", {}, brand);
    expect(email.subject).toContain("prueba");
    expect(email.text.length).toBeGreaterThan(10);
  });

  it("todas las plantillas devuelven asunto, HTML y texto plano, con el nombre del negocio", () => {
    const samples: Record<EmailTemplateName, unknown> = {
      "verification-code": { code: "000000" },
      "password-reset": { resetUrl: "https://ejemplo.com/x" },
      test: {},
    };
    for (const name of Object.keys(EMAIL_TEMPLATES) as EmailTemplateName[]) {
      const email = renderEmail(name, samples[name], brand);
      expect(email.subject.length).toBeGreaterThan(0);
      expect(email.html).toContain("Salto Alto");
      expect(email.text.length).toBeGreaterThan(0);
    }
  });

  it("el marco muestra el logo si el negocio tiene uno", () => {
    const email = renderEmail(
      "test",
      {},
      { name: "Salto Alto", logoUrl: "https://cdn.ejemplo.com/logo.webp" },
    );
    expect(email.html).toContain('<img src="https://cdn.ejemplo.com/logo.webp"');
  });

  it("escapa el HTML de lo que escribió una persona", () => {
    const email = renderEmail(
      "verification-code",
      { code: "123456", name: '<script>alert("x")</script>' },
      brand,
    );
    expect(email.html).not.toContain("<script>");
    expect(email.html).toContain("&lt;script&gt;");
    expect(escapeHtml(`a&b"c'd`)).toBe("a&amp;b&quot;c&#39;d");
  });

  it("rechaza datos inválidos (código que no es de 6 dígitos, enlace roto)", () => {
    expect(() => renderEmail("verification-code", { code: "12" }, brand)).toThrow();
    expect(() => renderEmail("password-reset", { resetUrl: "no es url" }, brand)).toThrow();
  });
});
